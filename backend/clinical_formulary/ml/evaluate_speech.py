"""Evaluate condition detection from consultation text, end to end, in English and Sinhala.

Pipeline: Component 1 symptom extraction (model/predict_voice.py) -> condition scope
(voice_scope.py: transcript findings + trained model + key-sign guard).

Run from backend/:  ..\\.venv\\Scripts\\python.exe manage.py shell -c "from clinical_formulary.ml.evaluate_speech import main; main()"
"""

import sys

from clinical_formulary.ml.speech_eval_set import CASES, NOT_SPECIFIC
from clinical_formulary.voice_scope import apply_condition_scope


def predict(text):
    from model.predict_voice import analyze_patient_consultation
    payload = analyze_patient_consultation(text)["payload"]
    scoped = apply_condition_scope(payload)
    return scoped["primary_diagnosis"]["condition_code"], scoped


def main(verbose=True, cases=None, title="Tuning set"):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    cases = CASES if cases is None else cases
    if verbose:
        print(f"== {title} ==")
    totals = {"en": [0, 0], "si": [0, 0]}
    misses = []
    for expected, languages in cases.items():
        for language, phrases in languages.items():
            for text in phrases:
                got, scoped = predict(text)
                totals[language][1] += 1
                if got == expected:
                    totals[language][0] += 1
                else:
                    misses.append((language, expected, got, text, scoped["condition_scope"]["findings"]))
    guard_ok = 0
    for text in NOT_SPECIFIC:
        got, scoped = predict(text)
        if got == "UNCLASSIFIED_OUT_OF_SCOPE":
            guard_ok += 1
        else:
            misses.append(("guard", "UNCLASSIFIED_OUT_OF_SCOPE", got, text, scoped["condition_scope"]["findings"]))
    if verbose:
        for language, (ok, n) in totals.items():
            print(f"{'English' if language == 'en' else 'Sinhala'}: {ok}/{n} correct ({ok / n:.0%})")
        print(f"Not-specific / unrelated phrases correctly not matched: {guard_ok}/{len(NOT_SPECIFIC)}")
        for language, expected, got, text, findings in misses:
            print(f"  MISS [{language}] expected {expected}, got {got}: {text}  | findings={findings}")
    return totals, guard_ok, misses
