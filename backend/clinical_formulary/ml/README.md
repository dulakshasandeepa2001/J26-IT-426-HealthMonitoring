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
