"""Medical conditions that change medicine safety, as heard in the voice transcript.

Only four conditions are tracked: the ones the six-condition formulary uses to
block or adjust medicines. What is found here is a proposal shown in Step 2;
the doctor confirms Yes / No / Unknown with the patient before it is saved.

Detection is deliberately simple and explainable: each result carries the
sentence it came from, so the doctor can see why it was proposed.
"""

import re

CONDITIONS = {
    'asthma_copd': 'Asthma / COPD',
    'pregnancy': 'Pregnancy / breastfeeding',
    'kidney_disease': 'Kidney disease',
    'liver_disease': 'Liver disease',
}
CONDITION_VALUES = ('yes', 'no', 'unknown')
VERSION = 'clinical-conditions-v1'

_PATTERNS = {
    'asthma_copd': [
        r'\basthma(?:tic)?\b', r'\bcopd\b', r'\bemphysema\b', r'\bchronic bronchitis\b',
        r'\bchronic obstructive\b', r'ඇදුම', r'ඇස්ත්මා', r'ආස්ත්මා',
    ],
    'pregnancy': [
        r'\bpregnan(?:t|cy)\b', r'\bexpecting a baby\b', r'\bbreast ?feeding\b', r'\blactating\b',
        r'\bnursing (?:a|my|the) baby\b', r'ගැබිණි', r'ගර්භණී', r'ගර්භනී', r'බඩින්', r'මව්කිරි', r'කිරි දෙන',
    ],
    'kidney_disease': [
        r'\bkidney (?:disease|problem|failure|issue|condition|damage|patient)s?\b',
        r'\b(?:chronic )?renal (?:failure|disease|impairment|insufficiency)\b', r'\bckd\b', r'\bdialysis\b',
        r'වකුගඩු(?!\s*ගල්)',  # "kidney stones" alone is not kidney disease
    ],
    'liver_disease': [
        r'\bliver (?:disease|problem|failure|issue|condition|damage|cirrhosis)s?\b', r'\bfatty liver\b',
        r'\bcirrhosis\b', r'\bhepatitis\b', r'අක්මා', r'සිරෝසිස්',
    ],
}
_COMPILED = {code: [re.compile(p) for p in patterns] for code, patterns in _PATTERNS.items()}
# English negation comes before the term ("no asthma", "not pregnant").
_NEG_BEFORE = re.compile(
    r"\b(?:no|not|never|denies|denied|without|don'?t have|doesn'?t have|no history of|no known|negative for|free of)\b"
    r"(?:\W+\w+){0,3}\W*$")
# Sinhala negation follows the term ("ඇදුම නෑ", "ගැබිණි නොවේ").
_NEG_AFTER = re.compile(r'^\W*(?:\S+\s+){0,2}?\S*(?:නෑ|නැහැ|නැත|නැති|නොවේ|නෙවෙයි|නෙමෙයි)')
# A relative's condition is family history, not the patient's.
_FAMILY = re.compile(
    r'\b(?:mother|father|mom|mum|dad|brother|sister|wife|husband|son|daughter|grandmother|grandfather|'
    r'grandma|grandpa|family|aunt|uncle|cousin)\b|අම්මා|තාත්තා|අයියා|අක්කා|නංගි|මල්ලි|බිරිඳ|සැමියා|පවුලේ|සීයා|ආච්චි')
_CLAUSES = re.compile(r'[.!?;\n।,]+|\bbut\b|නමුත්|හැබැයි')


def detect_conditions(text):
    """Return {code: {'value': 'yes'|'no', 'evidence': clause}} for conditions mentioned in text."""
    found = {}
    if not isinstance(text, str) or not text.strip():
        return found
    for clause in _CLAUSES.split(text.casefold()):
        clause = ' '.join(clause.split())
        if not clause or _FAMILY.search(clause):
            continue
        for code, patterns in _COMPILED.items():
            for pattern in patterns:
                match = pattern.search(clause)
                if not match:
                    continue
                negated = bool(_NEG_BEFORE.search(clause[:match.start()]) or _NEG_AFTER.search(clause[match.end():]))
                value = 'no' if negated else 'yes'
                # A positive mention anywhere wins over a negative one: the doctor resolves it.
                if code not in found or (value == 'yes' and found[code]['value'] == 'no'):
                    found[code] = {'value': value, 'evidence': clause[:160]}
                break
    return found


def _texts(payload):
    if not isinstance(payload, dict):
        return []
    member1 = payload.get('member1') if isinstance(payload.get('member1'), dict) else {}
    raw = member1.get('raw_output') if isinstance(member1.get('raw_output'), dict) else {}
    body = raw.get('payload') if isinstance(raw.get('payload'), dict) else payload
    notes = body.get('extracted_clinical_notes') if isinstance(body.get('extracted_clinical_notes'), dict) else {}
    texts = []
    for value in (notes.get('chief_complaint'), body.get('transcript_summary')):
        if isinstance(value, str) and value.strip() and value not in texts:
            texts.append(value)
    return texts


# Like _CLAUSES, but a decimal point ("25.5 kg") does not end a clause.
_WEIGHT_CLAUSES = re.compile(r'(?:(?<!\d)\.|\.(?!\d))+|[!?;\n।,]+|\bbut\b|නමුත්|හැබැයි')
_NUMBER = r'(\d{1,3}(?:\.\d{1,2})?)'
_KG = r'(?:kg|kgs|kilo(?:gram)?s?|කිලෝ(?:ග්‍රෑම්)?|කිලො)'
_WEIGHT_PATTERNS = [
    # "25 kg", "25.5 kilos", "කිලෝ 25", "25 කිලෝ"
    re.compile(_NUMBER + r'\s*' + _KG + r'(?!\w)'),
    re.compile(_KG + r'\s*' + _NUMBER),
    # "weight is 25", "weighs 25", "බර 25", "බර 25යි"
    re.compile(r'\b(?:weight|weighs|weighing)\b(?:\W+\w+){0,2}?\W+' + _NUMBER),
    re.compile(r'බර\S*\s*(?:\S+\s+){0,2}?' + _NUMBER),
]


def reported_weight(payload):
    """Weight in kg said in the consultation, as {'kg': float, 'evidence': clause}, or None.

    Like the conditions, this is only a proposal: the doctor checks it in Step 1 before saving.
    """
    for text in _texts(payload):
        for clause in _WEIGHT_CLAUSES.split(text.casefold()):
            clause = ' '.join(clause.split())
            if not clause or _FAMILY.search(clause):
                continue
            for pattern in _WEIGHT_PATTERNS:
                match = pattern.search(clause)
                if not match:
                    continue
                kg = float(match.group(1))
                if 0.5 <= kg <= 300:
                    return {'kg': kg, 'evidence': clause[:160]}
    return None


def reported_conditions(payload):
    """Conditions proposed by a stored consultation analysis (transcript plus structured flags)."""
    found = {}
    for text in _texts(payload):
        for code, item in detect_conditions(text).items():
            if code not in found or (item['value'] == 'yes' and found[code]['value'] == 'no'):
                found[code] = item
    member1 = payload.get('member1') if isinstance(payload, dict) and isinstance(payload.get('member1'), dict) else {}
    flags = member1.get('reported_assessments') if isinstance(member1.get('reported_assessments'), dict) else {}
    flag = flags.get('pregnant_or_breastfeeding')
    if flag is True:
        found['pregnancy'] = {'value': 'yes', 'evidence': 'Structured voice flag: pregnant or breastfeeding'}
    elif flag is False and 'pregnancy' not in found:
        found['pregnancy'] = {'value': 'no', 'evidence': 'Structured voice flag: not pregnant or breastfeeding'}
    return found
