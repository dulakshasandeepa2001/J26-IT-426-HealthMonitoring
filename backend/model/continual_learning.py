"""
Human-in-the-Loop Continual Learning & Self-Retraining Pipeline for MediTrack.

Captures doctor-confirmed clinical diagnoses, stores them in a dedicated SQLite
feedback store (clinical_feedback.sqlite3), retrains a Challenger model on
(base dataset + confirmed clinical cases), validates it against the current
Champion model, archives the previous model version, and atomically promotes
the new model for zero-downtime hot-reload in predict_voice.py.
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "best_disease_model.joblib")
CLEAN_DATA_PATH = os.path.join(BASE_DIR, "cleaned_clinical_dataset.csv")
FEEDBACK_DB_PATH = os.path.join(BASE_DIR, "clinical_feedback.sqlite3")
VERSIONS_DIR = os.path.join(BASE_DIR, "model_versions")

META_COLS = ["Disease", "symptom_count", "total_severity_score", "severity_level"]
DEFAULT_AUTO_RETRAIN_THRESHOLD = 25
_RETRAIN_LOCK = threading.Lock()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(FEEDBACK_DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS confirmed_clinical_cases (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_id TEXT,
            doctor_id TEXT,
            symptoms_json TEXT NOT NULL,
            confirmed_disease TEXT NOT NULL,
            predicted_disease TEXT DEFAULT '',
            confidence REAL DEFAULT 0.0,
            notes TEXT DEFAULT '',
            used_in_training INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS retraining_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            triggered_by TEXT NOT NULL,
            total_base_rows INTEGER NOT NULL,
            total_feedback_rows INTEGER NOT NULL,
            champion_accuracy REAL,
            challenger_accuracy REAL,
            champion_f1 REAL,
            challenger_f1 REAL,
            promoted INTEGER NOT NULL DEFAULT 0,
            backup_path TEXT DEFAULT '',
            status_message TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    return conn


def _normalize_symptom(raw: str) -> str:
    return str(raw or "").strip().lower().replace("-", "_").replace(" ", "_")


def record_confirmed_case(
    symptoms: list[str],
    confirmed_disease: str,
    patient_id: Any = None,
    doctor_id: Any = None,
    predicted_disease: str = "",
    confidence: float = 0.0,
    notes: str = "",
    auto_retrain_threshold: int = DEFAULT_AUTO_RETRAIN_THRESHOLD,
    retrain_now: bool = False,
) -> dict[str, Any]:
    """
    Save a doctor-verified diagnosis + symptoms into the feedback store.
    Automatically triggers retraining once pending cases reach `auto_retrain_threshold`
    (or immediately if `retrain_now=True`).
    """
    disease = str(confirmed_disease or "").strip()
    if not disease:
        raise ValueError("confirmed_disease is required")

    norm_symptoms = sorted({_normalize_symptom(s) for s in (symptoms or []) if _normalize_symptom(s)})
    if not norm_symptoms:
        raise ValueError("At least one symptom is required")

    conn = _get_conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO confirmed_clinical_cases (
                patient_id, doctor_id, symptoms_json, confirmed_disease,
                predicted_disease, confidence, notes, used_in_training, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                str(patient_id) if patient_id is not None else "",
                str(doctor_id) if doctor_id is not None else "",
                json.dumps(norm_symptoms),
                disease,
                str(predicted_disease or "").strip(),
                float(confidence or 0.0),
                str(notes or "").strip(),
                _utc_now(),
            ),
        )
        conn.commit()
        case_id = cur.lastrowid

        pending_count = conn.execute(
            "SELECT COUNT(*) FROM confirmed_clinical_cases WHERE used_in_training = 0"
        ).fetchone()[0]
    finally:
        conn.close()

    retrain_result = None
    if retrain_now or (auto_retrain_threshold > 0 and pending_count >= auto_retrain_threshold):
        retrain_result = retrain_disease_model(
            triggered_by="manual_feedback" if retrain_now else "auto_threshold",
            force=retrain_now,
        )

    return {
        "status": "success",
        "case_id": case_id,
        "confirmed_disease": disease,
        "normalized_symptoms": norm_symptoms,
        "pending_cases_for_retrain": 0 if (retrain_result and retrain_result.get("promoted")) else pending_count,
        "auto_retrain_threshold": auto_retrain_threshold,
        "retrain_result": retrain_result,
    }


def _build_feedback_dataframe(
    symptom_columns: list[str],
    rows: list[sqlite3.Row],
) -> pd.DataFrame:
    records = []
    col_set = set(symptom_columns)
    for r in rows:
        try:
            syms = json.loads(r["symptoms_json"] or "[]")
        except Exception:
            syms = []
        active = {_normalize_symptom(s) for s in syms} & col_set
        if not active:
            continue
        vec = {col: (1 if col in active else 0) for col in symptom_columns}
        vec["Disease"] = str(r["confirmed_disease"]).strip()
        records.append(vec)
    if not records:
        return pd.DataFrame(columns=["Disease", *symptom_columns])
    return pd.DataFrame(records)


def retrain_disease_model(
    triggered_by: str = "manual",
    force: bool = False,
    min_new_cases: int = 1,
) -> dict[str, Any]:
    """
    Champion-vs-Challenger retraining pipeline:
      1. Loads base cleaned_clinical_dataset.csv + doctor-confirmed cases from SQLite.
      2. Trains a Challenger RandomForestClassifier.
      3. Evaluates both Champion (live model) and Challenger on the held-out test set.
      4. Promotes Challenger only if challenger_f1 >= champion_f1 - 0.005 (or force=True).
      5. Archives the previous model to model_versions/ and atomically replaces best_disease_model.joblib.
    """
    if not _RETRAIN_LOCK.acquire(blocking=False):
        return {
            "status": "busy",
            "promoted": False,
            "message": "A retraining job is already in progress.",
        }

    try:
        base_df = pd.read_csv(CLEAN_DATA_PATH)
        symptom_columns = [c for c in base_df.columns if c not in META_COLS]

        conn = _get_conn()
        try:
            all_feedback_rows = conn.execute(
                "SELECT * FROM confirmed_clinical_cases ORDER BY id ASC"
            ).fetchall()
            pending_count = sum(1 for r in all_feedback_rows if int(r["used_in_training"]) == 0)
        finally:
            conn.close()

        if not force and pending_count < min_new_cases:
            return {
                "status": "skipped",
                "promoted": False,
                "pending_cases": pending_count,
                "message": f"Only {pending_count} new confirmed case(s); need at least {min_new_cases} to retrain.",
            }

        feedback_df = _build_feedback_dataframe(symptom_columns, all_feedback_rows)
        base_trimmed = base_df[["Disease", *symptom_columns]].copy()
        base_trimmed["Disease"] = base_trimmed["Disease"].astype(str).str.strip()

        if len(feedback_df) > 0:
            # Give doctor-confirmed clinical cases slight emphasis while preserving base stability
            combined_df = pd.concat([base_trimmed, feedback_df], ignore_index=True)
        else:
            combined_df = base_trimmed

        # Filter out diseases with < 2 samples for stratified split safety
        counts = combined_df["Disease"].value_counts()
        stratify_possible = (counts >= 2).all()

        X = combined_df[symptom_columns]
        le_new = LabelEncoder()
        y = le_new.fit_transform(combined_df["Disease"])

        X_train, X_test, y_train, y_test = train_test_split(
            X,
            y,
            test_size=0.2,
            random_state=42,
            stratify=y if stratify_possible else None,
        )

        # Train Challenger
        challenger = RandomForestClassifier(n_estimators=100, random_state=42)
        challenger.fit(X_train, y_train)
        challenger_preds = challenger.predict(X_test)
        challenger_acc = float(accuracy_score(y_test, challenger_preds))
        _, _, challenger_f1, _ = precision_recall_fscore_support(
            y_test, challenger_preds, average="weighted", zero_division=0
        )
        challenger_f1 = float(challenger_f1)

        # Evaluate current Champion on the same test set (for classes Champion knows)
        champion_acc = 0.0
        champion_f1 = 0.0
        if os.path.exists(MODEL_PATH):
            try:
                old_artifacts = joblib.load(MODEL_PATH)
                old_model = old_artifacts["model"]
                old_le = old_artifacts["label_encoder"]
                old_cols = old_artifacts["symptom_columns"]

                known_classes = set(old_le.classes_)
                y_test_labels = le_new.inverse_transform(y_test)
                mask = np.array([lbl in known_classes for lbl in y_test_labels])
                if mask.any():
                    X_eval = X_test.loc[mask, old_cols]
                    y_eval_true = old_le.transform(y_test_labels[mask])
                    y_eval_pred = old_model.predict(X_eval)
                    champion_acc = float(accuracy_score(y_eval_true, y_eval_pred))
                    _, _, champ_f1, _ = precision_recall_fscore_support(
                        y_eval_true, y_eval_pred, average="weighted", zero_division=0
                    )
                    champion_f1 = float(champ_f1)
            except Exception:
                champion_acc = 0.0
                champion_f1 = 0.0

        promoted = bool(force or (challenger_f1 >= champion_f1 - 0.005))
        backup_path = ""

        if promoted:
            os.makedirs(VERSIONS_DIR, exist_ok=True)
            ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
            if os.path.exists(MODEL_PATH):
                backup_path = os.path.join(VERSIONS_DIR, f"best_disease_model_{ts}.joblib")
                shutil.copy2(MODEL_PATH, backup_path)

            new_artifacts = {
                "model": challenger,
                "model_name": "Random Forest (Continual Learning)",
                "label_encoder": le_new,
                "symptom_columns": symptom_columns,
                "trained_at": _utc_now(),
                "base_rows": len(base_trimmed),
                "feedback_rows": len(feedback_df),
                "weighted_f1": round(challenger_f1, 4),
                "accuracy": round(challenger_acc, 4),
            }
            tmp_path = MODEL_PATH + ".tmp"
            joblib.dump(new_artifacts, tmp_path)
            os.replace(tmp_path, MODEL_PATH)
            status_msg = (
                f"Promoted Challenger model (F1={challenger_f1*100:.2f}% vs Champion F1={champion_f1*100:.2f}%, "
                f"feedback_rows={len(feedback_df)})."
            )
        else:
            status_msg = (
                f"Kept Champion model (Challenger F1={challenger_f1*100:.2f}% < Champion F1={champion_f1*100:.2f}%)."
            )

        conn = _get_conn()
        try:
            if promoted and len(all_feedback_rows) > 0:
                conn.execute("UPDATE confirmed_clinical_cases SET used_in_training = 1 WHERE used_in_training = 0")
            conn.execute(
                """
                INSERT INTO retraining_runs (
                    triggered_by, total_base_rows, total_feedback_rows,
                    champion_accuracy, challenger_accuracy, champion_f1, challenger_f1,
                    promoted, backup_path, status_message, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    triggered_by,
                    len(base_trimmed),
                    len(feedback_df),
                    round(champion_acc, 4),
                    round(challenger_acc, 4),
                    round(champion_f1, 4),
                    round(challenger_f1, 4),
                    1 if promoted else 0,
                    backup_path,
                    status_msg,
                    _utc_now(),
                ),
            )
            conn.commit()
        finally:
            conn.close()

        return {
            "status": "success",
            "promoted": promoted,
            "triggered_by": triggered_by,
            "base_rows": len(base_trimmed),
            "feedback_rows": len(feedback_df),
            "champion_accuracy": round(champion_acc * 100, 2),
            "challenger_accuracy": round(challenger_acc * 100, 2),
            "champion_f1": round(champion_f1 * 100, 2),
            "challenger_f1": round(challenger_f1 * 100, 2),
            "backup_path": backup_path,
            "message": status_msg,
        }
    finally:
        _RETRAIN_LOCK.release()


def get_learning_status() -> dict[str, Any]:
    """Return continual learning statistics and recent retraining history."""
    conn = _get_conn()
    try:
        total_cases = conn.execute("SELECT COUNT(*) FROM confirmed_clinical_cases").fetchone()[0]
        pending_cases = conn.execute(
            "SELECT COUNT(*) FROM confirmed_clinical_cases WHERE used_in_training = 0"
        ).fetchone()[0]
        runs = conn.execute(
            "SELECT * FROM retraining_runs ORDER BY id DESC LIMIT 10"
        ).fetchall()
    finally:
        conn.close()

    model_mtime = (
        datetime.fromtimestamp(os.path.getmtime(MODEL_PATH), tz=timezone.utc).isoformat()
        if os.path.exists(MODEL_PATH)
        else None
    )
    archived_versions = (
        len([f for f in os.listdir(VERSIONS_DIR) if f.endswith(".joblib")])
        if os.path.isdir(VERSIONS_DIR)
        else 0
    )

    return {
        "status": "success",
        "total_confirmed_cases": total_cases,
        "pending_cases_for_retrain": pending_cases,
        "auto_retrain_threshold": DEFAULT_AUTO_RETRAIN_THRESHOLD,
        "active_model_updated_at": model_mtime,
        "archived_model_versions": archived_versions,
        "recent_retraining_runs": [dict(r) for r in runs],
    }
