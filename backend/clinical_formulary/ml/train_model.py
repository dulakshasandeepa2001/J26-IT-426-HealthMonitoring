"""Train the condition model with the same method as model/train_models.py.

Method (unchanged from the 41-disease model):
  binary symptom features -> stratified 80/20 split -> Random Forest, XGBoost and MLP
  -> pick the best weighted F1 -> confusion matrix -> joblib artifact
  {model, model_name, label_encoder, symptom_columns}.

Added for honest reporting: per-class report, results on the real (Kaggle) test rows only,
5-fold cross-validation, and how many test rows also appear in the training rows.

Run from backend/:  ..\\.venv\\Scripts\\python.exe -m clinical_formulary.ml.train_model
"""

from pathlib import Path
import json
import time

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import LabelEncoder
from xgboost import XGBClassifier

HERE = Path(__file__).resolve().parent
DATA = HERE / "condition_dataset.csv"
MODEL_OUT = HERE / "condition_model.joblib"
CM_OUT = HERE / "confusion_matrix.png"
METRICS_OUT = HERE / "metrics.json"
SEED = 42


def main():
    df = pd.read_csv(DATA)
    features = [c for c in df.columns if c not in ("Disease", "source")]
    X = df[features]
    le = LabelEncoder()
    y = le.fit_transform(df["Disease"])
    print(f"Rows: {len(df)} | Conditions: {list(le.classes_)} | Features: {len(features)}")

    X_train, X_test, y_train, y_test, src_train, src_test = train_test_split(
        X, y, df["source"], test_size=0.2, random_state=SEED, stratify=y)
    train_keys = set(map(tuple, X_train.to_numpy()))
    overlap = int(sum(tuple(row) in train_keys for row in X_test.to_numpy()))
    print(f"Training: {len(X_train)}, Testing: {len(X_test)} ({overlap} test rows also appear in training)")

    models = {
        "Random Forest": RandomForestClassifier(n_estimators=200, random_state=SEED),
        "XGBoost": XGBClassifier(eval_metric="mlogloss", random_state=SEED),
        "MLP (Deep Neural Net)": MLPClassifier(hidden_layer_sizes=(128, 64), max_iter=600, random_state=SEED),
    }
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    results, best = {}, None
    for name, model in models.items():
        start = time.time()
        model.fit(X_train, y_train)
        train_time = time.time() - start
        start = time.time()
        pred = model.predict(X_test)
        latency = time.time() - start
        acc = accuracy_score(y_test, pred)
        prec, rec, f1, _ = precision_recall_fscore_support(y_test, pred, average="weighted", zero_division=0)
        real = (src_test == "kaggle").to_numpy()
        real_acc = accuracy_score(y_test[real], pred[real]) if real.any() else None
        cv_f1 = cross_val_score(type(model)(**model.get_params()), X, y, cv=cv, scoring="f1_weighted")
        results[name] = {
            "accuracy": round(acc * 100, 2), "precision": round(prec * 100, 2), "recall": round(rec * 100, 2),
            "f1": round(f1 * 100, 2), "real_kaggle_rows_accuracy": round(real_acc * 100, 2) if real_acc is not None else None,
            "cv5_f1_mean": round(cv_f1.mean() * 100, 2), "cv5_f1_std": round(cv_f1.std() * 100, 2),
            "train_seconds": round(train_time, 3), "latency_seconds": round(latency, 4),
        }
        print(f"\n[{name}] " + " | ".join(f"{k}={v}" for k, v in results[name].items()))
        if best is None or f1 > best[1]:
            best = (name, f1, model, pred)

    name, _, model, pred = best
    report = classification_report(y_test, pred, target_names=le.classes_, output_dict=True, zero_division=0)
    print(f"\nBest model: {name}\n" + classification_report(y_test, pred, target_names=le.classes_, zero_division=0))

    cm = confusion_matrix(y_test, pred)
    fig, ax = plt.subplots(figsize=(8, 7))
    image = ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(len(le.classes_)), le.classes_, rotation=35, ha="right")
    ax.set_yticks(range(len(le.classes_)), le.classes_)
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            ax.text(j, i, cm[i, j], ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "black")
    ax.set_xlabel("Predicted condition")
    ax.set_ylabel("Actual condition")
    ax.set_title(f"Condition model - {name}")
    fig.colorbar(image)
    fig.tight_layout()
    fig.savefig(CM_OUT, dpi=200)

    joblib.dump({"model": model, "model_name": name, "label_encoder": le, "symptom_columns": features}, MODEL_OUT)
    METRICS_OUT.write_text(json.dumps({
        "best_model": name, "rows": len(df), "features": features, "test_rows": int(len(X_test)),
        "test_rows_also_in_training": overlap, "models": results, "best_model_per_class": report,
        "note": "Most rows are generated from documented symptom frequencies; real-world accuracy is not established.",
    }, indent=2), encoding="utf-8")
    print(f"Saved {MODEL_OUT.name}, {CM_OUT.name}, {METRICS_OUT.name}")


if __name__ == "__main__":
    np.random.seed(SEED)
    main()
