"""Build the condition training dataset (same row format as the Kaggle disease dataset).

Sources of rows:
  * real   - the Kaggle disease-symptom rows for "Chicken pox" and "Gastroenteritis"
             (model/dataset.csv), mapped to the condition findings;
  * synthetic - generated from documented symptom frequencies, because influenza, measles,
             mumps and viral conjunctivitis are not in the Kaggle dataset.

Synthetic generation (fixed seed, reproducible):
  1. each finding of a condition is present with its clinical frequency (table below);
  2. each present finding is dropped with SPEECH_MISS_RATE, because voice extraction misses words;
  3. every other finding appears with NOISE_RATE (unrelated complaints);
  4. a row with no findings is resampled.
The frequencies are approximate values from CDC / WHO / NHS clinical descriptions and are
pending medical-advisor review, like the formulary. A model trained on generated data learns
these profiles; its test accuracy is not evidence of real-world accuracy.

Run from backend/:  ..\\.venv\\Scripts\\python.exe -m clinical_formulary.ml.build_dataset
"""

from pathlib import Path
import csv
import random

from clinical_formulary.voice_scope import LABELS, SYMPTOM_TO_FINDING

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[1]
KAGGLE = BACKEND / "model" / "dataset.csv"
OUT = HERE / "condition_dataset.csv"

FEATURES = list(LABELS)              # same findings the voice scope extracts at run time
SEED = 426
ROWS_PER_CONDITION = 500
SPEECH_MISS_RATE = 0.15
NOISE_RATE = 0.02

# finding -> how often it is present in the condition (approximate clinical frequencies).
FREQUENCIES = {
    "influenza": {  # CDC "Flu symptoms & complications"
        "fever": 0.85, "cough": 0.90, "body_aches": 0.70, "headache": 0.65, "chills": 0.60, "fatigue": 0.75,
        "sore_throat": 0.55, "runny_nose": 0.45, "vomiting": 0.10, "diarrhoea": 0.08, "nausea": 0.10,
    },
    "chickenpox": {  # CDC "Chickenpox signs & symptoms"
        "rash": 0.95, "blisters": 0.85, "itching": 0.90, "fever": 0.70, "fatigue": 0.50, "headache": 0.30, "body_aches": 0.10,
    },
    "measles": {  # CDC / WHO measles fact sheet (3 Cs + rash from the face)
        "fever": 0.95, "rash": 0.95, "cough": 0.80, "runny_nose": 0.75, "red_eyes": 0.70, "rash_from_face": 0.60,
        "mouth_spots": 0.45, "fatigue": 0.40, "watery_eyes": 0.30, "diarrhoea": 0.10,
    },
    "mumps": {  # CDC "Mumps signs & symptoms" (parotitis)
        "jaw_swelling": 0.85, "pain_chewing": 0.60, "fever": 0.70, "headache": 0.45, "fatigue": 0.40,
        "body_aches": 0.40, "swollen_glands": 0.30,
    },
    "viral_conjunctivitis": {  # NHS / AAO conjunctivitis (adenoviral)
        "red_eyes": 0.95, "watery_eyes": 0.80, "gritty_eyes": 0.55, "eye_itch": 0.45, "eye_discharge": 0.50,
        "runny_nose": 0.30, "sore_throat": 0.20, "fever": 0.10,
    },
    "viral_gastroenteritis": {  # NHS / CDC norovirus and rotavirus
        "diarrhoea": 0.90, "vomiting": 0.70, "nausea": 0.70, "abdominal_pain": 0.65, "fever": 0.35,
        "dehydration": 0.30, "headache": 0.20, "body_aches": 0.20, "fatigue": 0.30,
    },
}
KAGGLE_LABELS = {"Chicken pox": "chickenpox", "Gastroenteritis": "viral_gastroenteritis"}


def synthetic_rows(rng):
    rows = []
    for condition, frequencies in FREQUENCIES.items():
        made = 0
        while made < ROWS_PER_CONDITION:
            present = {f for f, p in frequencies.items() if rng.random() < p and rng.random() >= SPEECH_MISS_RATE}
            present |= {f for f in FEATURES if f not in frequencies and rng.random() < NOISE_RATE}
            if not present:
                continue
            rows.append((condition, present, "synthetic"))
            made += 1
    return rows


def kaggle_rows():
    rows = []
    with KAGGLE.open(newline="", encoding="utf-8") as handle:
        for record in csv.reader(handle):
            label = KAGGLE_LABELS.get(record[0].strip())
            if not label:
                continue
            symptoms = {cell.strip().replace(" ", "_") for cell in record[1:] if cell.strip()}
            present = {SYMPTOM_TO_FINDING[s] for s in symptoms if s in SYMPTOM_TO_FINDING}
            if present:
                rows.append((label, present, "kaggle"))
    return rows


def main():
    rng = random.Random(SEED)
    rows = synthetic_rows(rng) + kaggle_rows()
    with OUT.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["Disease", "source", *FEATURES])
        for condition, present, source in rows:
            writer.writerow([condition, source, *(1 if f in present else 0 for f in FEATURES)])
    counts = {}
    for condition, _, source in rows:
        counts[(condition, source)] = counts.get((condition, source), 0) + 1
    print(f"wrote {OUT.name}: {len(rows)} rows, {len(FEATURES)} features")
    for (condition, source), n in sorted(counts.items()):
        print(f"  {condition:<22} {source:<9} {n}")


if __name__ == "__main__":
    main()
