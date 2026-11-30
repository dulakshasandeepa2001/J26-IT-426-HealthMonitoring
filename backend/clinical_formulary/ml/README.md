# Condition model

Scores the conditions MediTrack's prescription intelligence supports (influenza, chickenpox,
measles, mumps, viral conjunctivitis, viral gastroenteritis) from the findings heard in a voice
consultation. It is used by `clinical_formulary/voice_scope.py`, which limits the voice result to
these conditions; the 41-disease Component 1 model (`model/`) is unchanged and its result is kept hidden.

## Method (same as `model/train_models.py`)

Binary symptom features → stratified 80/20 split → Random Forest, XGBoost and MLP → best weighted
F1 → confusion matrix → joblib artifact `{model, model_name, label_encoder, symptom_columns}`.

## Data (`condition_dataset.csv`, 3,240 rows, 26 findings)

| Source | Rows | Why |
|---|---|---|
| Kaggle disease-symptom dataset (`model/dataset.csv`) | 120 chickenpox + 120 gastroenteritis | the only two supported conditions in that dataset |
| Generated from documented symptom frequencies | 500 per condition | influenza, measles, mumps and conjunctivitis are not in the Kaggle data |

Generation (`build_dataset.py`, seed 426): each finding is present with its clinical
frequency (CDC / WHO / NHS descriptions, listed in the script), present findings are dropped 15% of
the time (voice extraction misses words), and unrelated findings appear 2% of the time.
**The frequencies are approximate and pending medical-advisor review.**

## Results (`metrics.json`)

| Model | Accuracy | Weighted F1 | 5-fold CV F1 | Real Kaggle test rows |
|---|---|---|---|---|
| Random Forest | 95.1% | 95.0% | 95.3 ± 0.7% | 100% |
| **XGBoost (selected)** | **95.7%** | **95.7%** | **95.6 ± 0.7%** | **100%** |
| MLP | 95.4% | 95.4% | 95.5 ± 1.1% | 100% |

## Limitations (read before quoting the numbers)

- Most rows are generated, so the model learns the symptom profiles used to generate them. Test
  accuracy shows it learned those profiles; **it is not evidence of real-world diagnostic accuracy**.
- 375 of the 648 test rows also occur in the training rows (26 yes/no findings give few distinct rows).
- Probabilities are over-confident (often above 0.99) on clear presentations; the UI shows them as a
  match ranking, and the doctor confirms the diagnosis.
- `voice_scope.py` adds a clinical guard: a condition whose hallmark findings are absent has its
  score multiplied by 0.25, and conditions need at least one matching finding to be listed.
- Real consultation data labelled by clinicians is needed to validate or retrain the model.

## Re-train

From `backend/`:

```
..\.venv\Scripts\python.exe -m clinical_formulary.ml.build_dataset
..\.venv\Scripts\python.exe -m clinical_formulary.ml.train_model
```

Training needs `xgboost` and `matplotlib` (installed in the project `.venv`).


# Medicine ranking model (Explainable AI)

Ranks the candidate medicines for the confirmed diagnosis and explains every rank. Used by
`clinical_formulary/ranking.py`; the explanation is shown only in the "AI Explanation" panel of the ranking.

- **Hybrid:** the safety rules (`safety.py`) run first and blocked medicines always go last; the
  model orders the rest.
- **Model:** XGBoost learning-to-rank (`rank:pairwise`) with monotone constraints, on 12 features:
  first-line, optional, treats the illness itself, target symptom reported / not reported, needed as
  an alternative, outside the target age group, all checks passed, other warnings, interaction or
  duplicate, dose calculated, form hard for a young child. Symptoms come from the voice transcript.
- **Explanation:** exact TreeSHAP contributions (`pred_contribs`): how much each factor raised or
  lowered the score, and why a medicine is above or below its neighbour. This is model reasoning,
  not medical evidence.
- **Data:** synthetic consultations screened by the real safety engine. Labels come from a written,
  provisional relevance policy (`ranking.relevance_policy`) until the doctor's rankings replace it.

Retrain (from `backend/`):

```
..\.venv\Scripts\python.exe manage.py shell -c "from clinical_formulary.ml.train_ranker import main; main()"
```

With the doctor's review: fill the `doctor_rank` column of `doctor_review_sheet.csv` (1 = best),
then run `main(doctor_labels='clinical_formulary/ml/doctor_review_sheet.csv')`.

Outputs: `ranker_model.json`, `ranker_meta.json` (metrics, feature importance), `doctor_review_sheet.csv`.
Metrics compare the rules-only order with the ML ranker on held-out consultations (NDCG@3, top-1).
While the labels come from the policy, high agreement shows the model learned that policy, not
clinical accuracy.
