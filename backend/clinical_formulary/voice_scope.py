"""Limit the voice consultation result to the supported conditions.

The Component 1 voice model (model/predict_voice.py) predicts 41 diseases, and only
two of the supported conditions (chickenpox, gastroenteritis) are among them. This module leaves that
model untouched and post-processes its payload:

1. The 41-disease result is kept but hidden under payload["other_conditions"].
2. The supported conditions are scored by the trained condition model (clinical_formulary/ml,
   same method as model/train_models.py), from the symptoms the voice model extracted plus a
   few condition findings it does not extract (jaw swelling, eye discharge, ...), in
   English and Sinhala. Symptom profiles supply the evidence shown for every score and are
   the fallback if the model file is missing.
3. If the symptoms strongly fit a serious condition outside the supported conditions (for example dengue),
   a warning is added without naming it, so it is never hidden silently.

Scores are evidence-matching scores for ranking, not calibrated probabilities.
"""

from functools import lru_cache
from pathlib import Path
import re

import joblib
import pandas as pd

from .formulary import load_formulary

VERSION = "condition-voice-scope-v1"

# Voice-model symptom codes (Kaggle columns) -> condition findings.
SYMPTOM_TO_FINDING = {
    "high_fever": "fever", "mild_fever": "fever",
    "cough": "cough",
    "muscle_pain": "body_aches", "joint_pain": "body_aches",
    "headache": "headache",
    "chills": "chills", "shivering": "chills",
    "fatigue": "fatigue", "lethargy": "fatigue", "malaise": "fatigue",
    "throat_irritation": "sore_throat", "patches_in_throat": "sore_throat",
    "runny_nose": "runny_nose", "congestion": "runny_nose", "continuous_sneezing": "runny_nose",
    "skin_rash": "rash", "red_spots_over_body": "rash", "nodal_skin_eruptions": "rash",
    "blister": "blisters",
    "itching": "itching",
    "redness_of_eyes": "red_eyes",
    "watering_from_eyes": "watery_eyes",
    "swelled_lymph_nodes": "swollen_glands",
    "diarrhoea": "diarrhoea",
    "vomiting": "vomiting",
    "nausea": "nausea",
    "abdominal_pain": "abdominal_pain", "stomach_pain": "abdominal_pain", "belly_pain": "abdominal_pain", "cramps": "abdominal_pain",
    "dehydration": "dehydration", "sunken_eyes": "dehydration",
}

# Findings the voice model does not extract, matched directly in the transcript (English + Sinhala).
EXTRA_FINDINGS = {
    "fever": [r"\bfever\b", r"\bfeverish\b", r"\btemperature\b", "උණ"],
    "cough": [r"\bcough(?:ing)?\b", "කැස්ස", "කැස්සත්", "කහිනවා"],
    "headache": [r"\bhead ?ache\b", "ඔළුවේ කැක්කුම", "ඔලුවේ කැක්කුම", "ඔළුව රිදෙනවා", "හිසරදය"],
    "chills": [r"\bchills?\b", r"\bshivering\b", "හීතල", "වෙව්ලනවා"],
    "fatigue": [r"\b(?:tired|tiredness|fatigue|weakness)\b", "මහන්සි", "දුර්වල"],
    "nausea": [r"\bnause(?:a|ous)\b", "ඔක්කාරය", "ඔක්කාර"],
    "body_aches": [r"\bbody ?aches?\b", r"\baching all over\b", "ඇඟ රිදෙනවා", "ඇඟපත රිදෙනවා", "ඇඟ රිදීම"],
    "sore_throat": [r"\bsore throat\b", "උගුර රිදෙනවා", "උගුරේ අමාරුව"],
    "runny_nose": [r"\brunny nose\b", "හෙම්බිරිස්සාව", "සෙම"],
    "rash": [r"\brash\b", r"\bspots\b", "කුෂ්ඨ", "පලු", "ලප"],
    "blisters": [r"\bblisters?\b", r"\bblister-like\b", r"\bfluid[- ]filled\b", r"\bwater blisters?\b",
                 r"\bfilled with (?:water|fluid)\b", "බිබිලි", "දියර බිබිලි"],
    "itching": [r"\bitch(?:y|ing)\b", "කසනවා", "කැසීම"],
    "rash_from_face": [r"\brash (?:started|starting|began) (?:on|from) the face\b", r"\bspread(?:ing)? from (?:the )?face\b",
                       "මුහුණේ ඉඳන්", "මුහුණෙන් පටන්", "මූණේ ඉඳන්"],
    "mouth_spots": [r"\bwhite spots? (?:in|inside) (?:the )?mouth\b", r"\bkoplik\b", r"කටේ\S*(?:\s+\S+){0,3}\s+සුදු\s*ලප"],
    # Words may come between the body part and the sign ("my jaw is very swollen", "කම්මුල් දෙකම ඉදිමුණා").
    "jaw_swelling": [r"\b(?:jaw|cheeks?)\b(?:\W+\w+){0,3}\W+(?:swollen|swelling|swelled|puffy|puffed)\b",
                     r"\b(?:swollen|swelling|puffy)\b(?:\W+\w+){0,3}\W+(?:jaw|cheeks?)\b",
                     r"\bswelling\b(?:\W+\w+){0,3}\W+ears?\b", r"\bears?\b(?:\W+\w+){0,3}\W+(?:swollen|swelling|puffy)\b",
                     r"\bparotid\b",
                     r"(?:කම්මුල|හක්ක|හකු|කන්|කන\s+යට)\S*(?:\s+\S+){0,3}\s+ඉදිම"],
    "pain_chewing": [r"\bpain (?:when|while) (?:chewing|eating|swallowing)\b", r"\b(?:hard|painful) to chew\b",
                     r"\bhurts? to (?:chew|eat|swallow)\b", r"\bpainful (?:when|while) (?:chewing|eating)\b",
                     r"\b(?:trouble|difficulty|problems?) (?:chewing|eating|swallowing)\b",
                     "හපනකොට රිදෙනවා", "කනකොට රිදෙනවා", "හපන්න අමාරුයි", "කන්න අමාරු", "කෑම කන්න බෑ", "කන්න බෑ"],
    "red_eyes": [r"\bred eyes?\b", r"\beyes?\b(?:\W+\w+){0,3}\W+(?:red(?:dish|ness)?|pink|bloodshot)\b",
                 r"\b(?:red(?:ness)?|pink|bloodshot)\b(?:\W+\w+){0,2}\W+eyes?\b",
                 r"\bpink eye\b", r"(?:ඇස්|ඇස|ඇහැ)\S*(?:\s+\S+){0,3}\s+රතු"],
    "watery_eyes": [r"\bwatery eyes?\b", r"\beyes?\b(?:\W+\w+){0,4}\W+water(?:y|ing)\b", r"\beyes?\b.{0,25}\band watery\b",
                    r"\b(?:keeps?|keep on) watering\b", r"\btearing\b", "කඳුළු ගලනවා",
                    r"(?:ඇස්|ඇස)\S*(?:\s+\S+){0,3}\s+(?:කඳුළු|වතුර)"],
    "eye_itch": [r"\bitchy eyes?\b", r"\beyes?\b(?:\W+\w+){0,5}\W+itch(?:y|ing)?\b", r"(?:ඇස්|ඇස)\S*(?:\s+\S+){0,2}\s+කස"],
    "gritty_eyes": [r"\bgritty\b", r"\bsand in (?:my |the )?eyes?\b", r"\bsomething in (?:my |the )?eyes?\b",
                    r"\bburning eyes?\b", r"\beyes?\b(?:\W+\w+){0,4}\W+burn(?:ing|s)?\b",
                    r"(?:ඇස්|ඇස)\S*(?:\s+\S+){0,4}\s+(?:දනවා|දැවෙනවා|දවනවා|හිරිවැටෙනවා)"],
    "eye_discharge": [r"\b(?:eye )?discharge from (?:the |my )?eyes?\b", r"\bsticky (?:eyes?|discharge)\b", r"\beye discharge\b",
                      r"\beyes? stuck together\b", r"\beyes?\b(?:\W+\w+){0,4}\W+(?:gooey|goopy|crusty|crusted|pus)\b",
                      r"\bcrust(?:y|ed)?\b(?:\W+\w+){0,3}\W+(?:lashes|eyelids?|eyes?)\b",
                      "ඇස් වලින් කබ", "ඇසේ කබ", "කබ එනවා", "කබ බැඳිලා", r"(?:ඇස්|ඇස)\S*(?:\s+\S+){0,2}\s+ඇලිලා"],
    "diarrhoea": [r"\bdiarr?h(?:o)?ea\b", r"\bloose (?:motions|stools?)\b", r"\bwatery stools?\b", "පාචනය", "බඩ යනවා"],
    "vomiting": [r"\bvomit(?:ing|ed)?\b", r"\bthrowing up\b", "වමනය", "වමන"],
    "abdominal_pain": [r"\bstomach (?:ache|cramps?|pain)\b", r"\babdominal (?:cramps?|pain)\b", "බඩේ කැක්කුම", "බඩ රිදෙනවා"],
}
# A patient or doctor naming the condition is weak evidence on its own.
NAMED = {
    "influenza": [r"\bflu\b", r"\binfluenza\b"],
    "chickenpox": [r"\bchicken ?pox\b", r"\bvaricella\b", "පැපොල"],
    "measles": [r"\bmeasles\b", "සරම්ප"],
    "mumps": [r"\bmumps\b", "කම්මුල්ගාය"],
    "viral_conjunctivitis": [r"\bconjunctivitis\b", r"\bpink eye\b", "ඇස් අමාරුව", "ඇස් ලෙඩේ"],
    "viral_gastroenteritis": [r"\bgastro(?:enteritis)?\b", r"\bstomach (?:flu|bug)\b"],
}

LABELS = {
    "fever": "fever", "cough": "cough", "body_aches": "body aches", "headache": "headache", "chills": "chills",
    "fatigue": "tiredness", "sore_throat": "sore throat", "runny_nose": "runny nose", "rash": "rash",
    "blisters": "fluid-filled blisters", "itching": "itching", "rash_from_face": "rash spreading from the face",
    "mouth_spots": "white spots in the mouth", "jaw_swelling": "jaw / cheek swelling", "pain_chewing": "pain when chewing",
    "swollen_glands": "swollen glands", "red_eyes": "red eyes", "watery_eyes": "watery eyes", "eye_itch": "itchy eyes",
    "gritty_eyes": "gritty eyes", "eye_discharge": "eye discharge", "diarrhoea": "diarrhoea", "vomiting": "vomiting",
    "nausea": "nausea", "abdominal_pain": "abdominal pain / cramps", "dehydration": "dehydration",
}

# Symptom profiles: finding -> weight. A condition without any hallmark finding is heavily discounted.
PROFILES = {
    "influenza": {
        "label": "Influenza", "icd": "J11.1",
        "weights": {"fever": 3, "cough": 2, "body_aches": 2, "headache": 1, "chills": 1, "fatigue": 1, "sore_throat": 1, "runny_nose": 0.5},
        "hallmarks": [{"fever", "cough"}, {"fever", "body_aches"}],
        "against": {"rash": 0.5, "blisters": 0.4, "diarrhoea": 0.6, "jaw_swelling": 0.5},
    },
    "chickenpox": {
        "label": "Chickenpox", "icd": "B01.9",
        "weights": {"blisters": 3, "rash": 2, "itching": 2, "fever": 1, "fatigue": 0.5},
        "hallmarks": [{"blisters"}, {"rash", "itching"}],
        "against": {},
    },
    "measles": {
        "label": "Measles", "icd": "B05.9",
        "weights": {"rash": 3, "fever": 2, "red_eyes": 1.5, "runny_nose": 1, "cough": 1, "rash_from_face": 1.5, "mouth_spots": 2},
        "hallmarks": [{"rash", "fever"}],
        "against": {"blisters": 0.5, "itching": 0.8},
    },
    "mumps": {
        "label": "Mumps", "icd": "B26.9",
        "weights": {"jaw_swelling": 4, "pain_chewing": 2, "swollen_glands": 1, "fever": 1, "headache": 0.5},
        "hallmarks": [{"jaw_swelling"}, {"swollen_glands", "pain_chewing"}],
        "against": {},
    },
    "viral_conjunctivitis": {
        "label": "Viral conjunctivitis", "icd": "B30.9",
        "weights": {"red_eyes": 3, "watery_eyes": 2, "eye_itch": 1, "gritty_eyes": 1, "eye_discharge": 1, "runny_nose": 0.5},
        "hallmarks": [{"red_eyes"}, {"watery_eyes", "eye_itch"}, {"watery_eyes", "gritty_eyes"}, {"eye_discharge"}],
        "against": {"rash": 0.5, "fever": 0.8},
    },
    "viral_gastroenteritis": {
        "label": "Viral gastroenteritis", "icd": "A08.4",
        "weights": {"diarrhoea": 3, "vomiting": 2, "nausea": 1, "abdominal_pain": 1, "dehydration": 1, "fever": 0.5},
        "hallmarks": [{"diarrhoea"}, {"vomiting"}],
        "against": {"cough": 0.8, "rash": 0.6},
    },
}
NAMED_WEIGHT = 1.5           # added when the condition is named in the conversation
HALLMARK_MISSING = 0.25      # multiplier when no hallmark combination is present
MIN_SCORE = 0.15             # below this a condition is not listed

# Voice-model labels for conditions that are serious and outside the supported conditions.
SERIOUS_OUTSIDE = {"dengue", "typhoid", "malaria", "pneumonia", "tuberculosis", "heart attack", "hepatitis",
                   "paralysis", "jaundice", "meningitis", "aids", "bronchial asthma", "urinary tract infection"}

_NEG_BEFORE = re.compile(r"\b(?:no|not|never|denies|denied|without|don'?t have|doesn'?t have|no history of|negative for)\b(?:\W+\w+){0,3}\W*$")
_NEG_AFTER = re.compile(r"^\W*(?:\S+\s+){0,2}?\S*(?:නෑ|නැහැ|නැත|නැති|නොවේ|නෙවෙයි)")
# "Does not stop / not going down" after a symptom means it persists, not that it is absent.
_PERSISTS_AFTER = re.compile(r"^\W*(?:\S+\s+){0,1}?(?:නවතින්නේ|නවතින්නෙ|නතර වෙන්නේ|අඩු වෙන්නේ|අඩු වෙන්නෙ|අඩුවෙන්නේ|බහින්නේ|බහින්නෙ|හොඳ වෙන්නේ)\s*(?:නෑ|නැහැ|නැත)")
_CLAUSES = re.compile(r"[.!?;\n।,]+|\bbut\b|නමුත්|හැබැයි")
_EYE_WORDS = r"\beyes?\b|ඇස්|ඇස|ඇහැ"
_SKIN_WORDS = r"\brash\b|\bspots?\b|\bskin\b|කුෂ්ඨ|පලු|ලප|බිබිලි|ඇඟ"


def _matches(patterns, text):
    """Phrases present (not negated) in the transcript, by clause."""
    for clause in _CLAUSES.split(text.casefold()):
        clause = " ".join(clause.split())
        for pattern in patterns:
            match = re.search(pattern, clause)
            if not match:
                continue
            after = clause[match.end():]
            negated_after = _NEG_AFTER.search(after) and not _PERSISTS_AFTER.search(after)
            if not (_NEG_BEFORE.search(clause[:match.start()]) or negated_after):
                return True
    return False


def findings_from(payload):
    """Condition findings from the voice model's symptoms plus the transcript."""
    found = set()
    for item in payload.get("extracted_symptoms") or []:
        code = item.get("symptom_code") if isinstance(item, dict) else None
        if code in SYMPTOM_TO_FINDING:
            found.add(SYMPTOM_TO_FINDING[code])
    text = payload.get("transcript_summary") or ""
    if isinstance(text, str) and text.strip():
        for finding, patterns in EXTRA_FINDINGS.items():
            if finding not in found and _matches(patterns, text):
                found.add(finding)
        # "Red" said in another clause than "eyes" ("ඇස් කසනවා, රතු පාටයි"): the eyes are red
        # when the eyes are mentioned and that clause is not about the skin.
        lowered = text.casefold()
        if "red_eyes" not in found and re.search(_EYE_WORDS, lowered):
            for clause in _CLAUSES.split(lowered):
                if re.search(_SKIN_WORDS, clause):
                    continue
                if _matches([r"\b(?:red|pink|bloodshot)\b", "රතු"], clause):
                    found.add("red_eyes")
                    break
        # Itching said apart from "eyes" ("ඇස් වලින් වතුර එනවා, කසනවා") is eye itching when the
        # eyes are mentioned and nothing about the skin was said.
        if ("itching" in found and "eye_itch" not in found and re.search(_EYE_WORDS, lowered)
                and not re.search(_SKIN_WORDS, lowered)):
            found.add("eye_itch")
        # Same for "water/tears coming" in a clause next to the eyes ("ඇස කසනවා, වතුර එනවා").
        if ("watery_eyes" not in found and re.search(_EYE_WORDS, lowered) and not re.search(_SKIN_WORDS, lowered)
                and _matches([r"\bwater(?:y|ing)\b", r"\btears?\b", r"(?:වතුර|කඳුළු)\s*(?:එනවා|ගලනවා|යනවා)"], text)):
            found.add("watery_eyes")
    named = {code for code, patterns in NAMED.items() if isinstance(text, str) and _matches(patterns, text)}
    return found, named


MODEL_PATH = Path(__file__).resolve().parent / "ml" / "condition_model.joblib"
ML_MIN_PROBABILITY = 0.10


@lru_cache(maxsize=1)
def load_condition_model():
    """The trained condition model (clinical_formulary/ml), or None if it is missing or unreadable."""
    if not MODEL_PATH.exists():
        return None
    try:
        return joblib.load(MODEL_PATH)
    except Exception:  # a broken artifact must not break the consultation; rules are used instead
        return None


def ml_probabilities(found):
    """{condition: probability} from the trained model for these findings, or None."""
    artifact = load_condition_model()
    if artifact is None:
        return None
    columns = artifact["symptom_columns"]
    row = pd.DataFrame([[1 if f in found else 0 for f in columns]], columns=columns)
    probabilities = artifact["model"].predict_proba(row)[0]
    return {str(c): float(p) for c, p in zip(artifact["label_encoder"].classes_, probabilities)}


def has_hallmark(code, found, named=frozenset()):
    """True when one of the condition's key-sign combinations was heard, or the condition was named
    in the conversation ("the child has mumps"); the doctor still confirms the diagnosis."""
    return code in named or any(h <= found for h in PROFILES[code]["hallmarks"])


def score_conditions(found, named):
    """[(code, score, evidence)] for the supported conditions, best first.

    The trained model gives the score when available; the symptom profiles give the evidence
    and decide which conditions are eligible (at least one matching finding or named)."""
    rule_results = _rule_scores(found, named)
    probabilities = ml_probabilities(found) if found else None
    if probabilities is None:
        return [item for item in rule_results if item[1] >= MIN_SCORE or has_hallmark(item[0], found, named)]
    # Clinical guard: a condition whose hallmark findings are absent cannot lead on probability alone,
    # and one whose hallmark was heard is never dropped for a low probability.
    ml_results = []
    for code, _, evidence in rule_results:
        probability = probabilities.get(code, 0.0)
        hallmark = has_hallmark(code, found, named)
        if not hallmark:
            probability *= HALLMARK_MISSING
        if hallmark or probability >= ML_MIN_PROBABILITY:
            ml_results.append((code, round(probability, 4), evidence))
    ml_results.sort(key=lambda item: -item[1])
    return ml_results


def _rule_scores(found, named):
    """Profile-matching scores (also the fallback when the trained model is unavailable)."""
    results = []
    for code, profile in PROFILES.items():
        weights = profile["weights"]
        matched = [f for f in weights if f in found]
        if not matched and code not in named:
            continue
        score = sum(weights[f] for f in matched) / sum(weights.values())
        if code in named:
            score = min(1.0, score + NAMED_WEIGHT / sum(weights.values()))
        if not has_hallmark(code, found, named):
            score *= HALLMARK_MISSING
        for finding, factor in profile["against"].items():
            if finding in found and finding not in weights:
                score *= factor
        evidence = [LABELS[f] for f in matched]
        if code in named:
            evidence.append("named in the conversation")
        results.append((code, round(score, 4), evidence))
    results.sort(key=lambda item: -item[1])
    return results


def _diagnosis(code, score, evidence, severity=None):
    profile = PROFILES[code]
    return {
        "condition_code": code,
        "condition_label": profile["label"],
        "icd_10_code": profile["icd"],
        "confidence": score,
        **({"severity_level": severity} if severity else {}),
        "evidence": evidence,
        "clinical_description": f"Matched findings: {', '.join(evidence)}." if evidence else "",
    }


def _outside_scope_alert(original_primary, best_score):
    """Warn (without naming it) when the voice model strongly suggests a serious condition outside the supported conditions."""
    if not isinstance(original_primary, dict):
        return None
    label = str(original_primary.get("condition_label") or "").casefold()
    code = str(original_primary.get("condition_code") or "").casefold()
    confidence = float(original_primary.get("confidence") or 0)
    in_scope = any(word in label or word in code for word in ("chicken", "gastroenteritis"))
    if in_scope or code in ("no_speech_detected", "unclassified_out_of_scope"):
        return None
    serious = any(word in label for word in SERIOUS_OUTSIDE)
    if (serious and confidence >= 0.35) or (confidence >= 0.5 and best_score < 0.3):
        return {
            "message": "These symptoms may also fit a condition outside the supported conditions. "
                       "Assess clinically before confirming a diagnosis.",
            "serious": serious,
        }
    return None


def _scoring_info():
    artifact = load_condition_model()
    if artifact is None:
        return {"method": "symptom_profiles"}
    return {"method": "ml", "model": artifact["model_name"], "artifact": MODEL_PATH.name}


def apply_condition_scope(payload):
    """Return a copy of the voice payload limited to the supported conditions (the original result is kept, hidden)."""
    if not isinstance(payload, dict):
        return payload
    original_primary = payload.get("primary_diagnosis")
    if isinstance(original_primary, dict) and original_primary.get("condition_code") == "NO_SPEECH_DETECTED":
        return payload
    found, named = findings_from(payload)
    ranked = score_conditions(found, named)
    severity = original_primary.get("severity_level") if isinstance(original_primary, dict) else None
    scoped = dict(payload)
    scoped["other_conditions"] = {
        "hidden": True,
        "primary_diagnosis": original_primary,
        "differential_diagnoses": payload.get("differential_diagnoses") or [],
        "recommended_precautions": payload.get("recommended_precautions") or [],
        "suggested_treatment_categories": payload.get("suggested_treatment_categories") or [],
    }
    alert = _outside_scope_alert(original_primary, ranked[0][1] if ranked else 0.0)
    # Only a condition whose hallmark signs were heard can be proposed; non-specific symptoms
    # (for example fever alone) list the possibilities for the doctor to choose from instead.
    specific = [item for item in ranked if has_hallmark(item[0], found, named)]
    if specific:
        code, score, evidence = specific[0]
        scoped["primary_diagnosis"] = _diagnosis(code, score, evidence, severity)
        scoped["differential_diagnoses"] = [_diagnosis(c, s, e) for c, s, e in ranked if c != code]
        condition = load_formulary()["conditions"][code]
        scoped["recommended_precautions"] = list(condition.get("advice", []))
        scoped["suggested_treatment_categories"] = [c.get("purpose") for c in condition["candidates"] if c.get("purpose")]
    elif ranked:
        scoped["primary_diagnosis"] = {
            "condition_code": "UNCLASSIFIED_OUT_OF_SCOPE",
            "condition_label": "Symptoms are not specific enough to match a supported condition",
            "confidence": 0.0,
            **({"severity_level": severity} if severity else {}),
            "evidence": [],
            "clinical_description": "None of the key signs was heard. Choose a possible condition below only after clinical assessment.",
        }
        scoped["differential_diagnoses"] = [_diagnosis(c, s, e) for c, s, e in ranked]
        scoped["recommended_precautions"] = [
            "Ask about specific signs: cough with body aches, a rash or blisters, jaw swelling, red eyes, diarrhoea or vomiting",
            "Assess the patient clinically",
        ]
        scoped["suggested_treatment_categories"] = []
    else:
        scoped["primary_diagnosis"] = {
            "condition_code": "UNCLASSIFIED_OUT_OF_SCOPE",
            "condition_label": "No match among the supported conditions",
            "confidence": 0.0,
            **({"severity_level": severity} if severity else {}),
            "evidence": [],
            "clinical_description": "The symptoms heard do not match influenza, chickenpox, measles, mumps, viral conjunctivitis or viral gastroenteritis.",
        }
        scoped["differential_diagnoses"] = []
        scoped["recommended_precautions"] = ["Assess the patient clinically"]
        scoped["suggested_treatment_categories"] = []
    scoped["condition_scope"] = {
        "version": VERSION,
        "supported": [{"code": code, "label": PROFILES[code]["label"]} for code in PROFILES],
        "findings": sorted(LABELS[f] for f in found),
        "outside_scope_alert": alert,
        "scoring": _scoring_info(),
        "note": "Scores come from a model trained mostly on generated symptom profiles; treat them as a ranking, not a diagnosis.",
    }
    return scoped
