"""Machine-learning ranking of the screened candidate medicines, with an explanation for each one.

Hybrid design:
  1. Safety gate (safety.py): blocked medicines always go last, whatever the model says.
  2. Ranking model: a gradient-boosted tree ranker (XGBoost, trained by ml/train_ranker.py)
     scores the remaining candidates from the features below.
  3. Explanation: exact TreeSHAP contributions (XGBoost ``pred_contribs``) show how much each
     feature raised or lowered a medicine's score, and why it sits above the next one.

The explanation describes the model's reasoning, not medical evidence; the safety rules and
their sources (shown separately in "AI Explanation") are the evidence. Without the model file the
candidates keep the guideline order and no model explanation is given.
"""

from functools import lru_cache
import json
from pathlib import Path

from .formulary import load_formulary

ML_DIR = Path(__file__).resolve().parent / 'ml'
MODEL_PATH = ML_DIR / 'ranker_model.json'
META_PATH = ML_DIR / 'ranker_meta.json'

FEATURES = (
    'first_line', 'optional_use', 'core_treatment', 'symptom_heard', 'symptom_not_heard',
    'alternative_needed', 'outside_target_age', 'all_checks_passed', 'other_warnings',
    'interaction_or_duplicate', 'dose_ready', 'form_hard_for_child',
)
# Direction the model is allowed to use each feature in (XGBoost monotone constraints), so an
# explanation can never say, for example, that a safety warning made a medicine more suitable.
MONOTONE = {
    'first_line': 1, 'optional_use': -1, 'core_treatment': 1, 'symptom_heard': 1, 'symptom_not_heard': -1,
    'alternative_needed': 1, 'outside_target_age': -1, 'all_checks_passed': 1, 'other_warnings': -1,
    'interaction_or_duplicate': -1, 'dose_ready': 1, 'form_hard_for_child': -1,
}

# Treats the illness itself (or is the core treatment), not only a symptom.
CORE = {
    'influenza': {'oseltamivir', 'zanamivir', 'baloxavir'},
    'chickenpox': {'acyclovir', 'valacyclovir'},
    'measles': {'vitamin_a'},
    'viral_gastroenteritis': {'ors', 'zinc'},
}
# Symptom-directed medicines and the voice findings (voice_scope) they are meant for.
TARGETS = {
    'paracetamol': {'fever', 'body_aches', 'headache', 'jaw_swelling', 'pain_chewing'},
    'ibuprofen': {'jaw_swelling', 'pain_chewing', 'fever'},
    'dextromethorphan': {'cough'},
    'calamine_lotion': {'itching', 'rash', 'blisters'},
    'chlorphenamine': {'itching'},
    'saline_nasal_drops': {'runny_nose'},
    'hypromellose_eye_drops': {'red_eyes', 'gritty_eyes', 'eye_itch', 'watery_eyes', 'eye_discharge'},
    'cmc_eye_drops': {'red_eyes', 'gritty_eyes', 'eye_itch', 'watery_eyes', 'eye_discharge'},
    'ondansetron': {'vomiting', 'nausea'},
    'loperamide': {'diarrhoea'},
}
CONDITION_TARGETS = {('measles', 'ors'): {'diarrhoea', 'vomiting', 'dehydration'}}
# Age group a medicine is mainly recommended for, from the formulary "when" text: (from, below) months.
TARGET_AGE = {
    'zinc': (None, 60, 'children under 5 years'),
    'acyclovir': (156, None, 'patients 13 years and older (or higher-risk children)'),
    'valacyclovir': (156, None, 'patients 13 years and older (or higher-risk children)'),
}
HIGH_RISK = ('asthma_copd', 'kidney_disease', 'liver_disease', 'pregnancy')
CHILD_FORM_MONTHS = 72
EASY_FORMS = ('liquid', 'suspension', 'syrup', 'solution', 'drops', 'lotion', 'granules', 'dispersible',
              'sachet', 'orally disintegrating')
FORM_EXEMPT = {'vitamin_a'}  # capsule contents are given by mouth to young children (WHO)
SHARED_CLASSES = {'antiviral', 'ocular_lubricant'}


def _is_alternative(candidate):
    text = f"{candidate.get('purpose', '')} {candidate.get('when', '')}".casefold()
    return 'alternative' in text or 'instead of' in text or 'cannot be used' in text


def candidate_features(condition_code, result, results, facts, findings):
    """Feature values (and the details used in the explanation) for one screened candidate.

    ``findings`` is the set of voice findings (voice_scope codes), or None when no consultation
    transcript is available; then the symptom features stay 0 (unknown, not "absent")."""
    meds = load_formulary()['medicines']
    med_id = result.get('medicine')
    med = meds.get(med_id, {})
    candidate = result.get('candidate') or {}
    priority = candidate.get('priority', 3)
    checks = result.get('checks', {})
    targets = CONDITION_TARGETS.get((condition_code, med_id), TARGETS.get(med_id))
    heard = sorted(targets & findings) if (targets and findings is not None) else []
    details = {'heard': heard, 'targets': sorted(targets) if targets else []}

    # A first-line medicine with an overlapping class that cannot be used makes this alternative needed.
    alternative_needed = 0
    if _is_alternative(candidate):
        own = set(med.get('classes', [])) & SHARED_CLASSES
        for other in results:
            other_med = meds.get(other.get('medicine'), {})
            if (other is not result and (other.get('candidate') or {}).get('priority') == 1
                    and own & set(other_med.get('classes', [])) and other.get('status') == 'blocked'):
                alternative_needed = 1
                details['replaces'] = other.get('name')
                break

    outside = 0
    if med_id in TARGET_AGE and facts.age_months is not None:
        low, high, label = TARGET_AGE[med_id]
        risk = any(facts.conditions.get(code) == 'yes' for code in HIGH_RISK)
        if (low is not None and facts.age_months < low and not risk) or (high is not None and facts.age_months >= high):
            outside = 1
            details['target_age'] = label

    interaction = int(checks.get('interactions') in ('warning', 'block') or checks.get('duplicates') in ('warning', 'block'))
    other_warnings = sum(1 for check, value in checks.items()
                         if value == 'warning' and check not in ('interactions', 'duplicates'))
    products = str(med.get('products') or '').casefold()
    hard_form = int(facts.age_months is not None and facts.age_months < CHILD_FORM_MONTHS and med_id not in FORM_EXEMPT
                    and bool(products) and not any(word in products for word in EASY_FORMS))
    values = {
        'first_line': int(priority == 1),
        'optional_use': int(priority == 3),
        'core_treatment': int(med_id in CORE.get(condition_code, ())),
        'symptom_heard': int(bool(heard)),
        'symptom_not_heard': int(bool(targets) and findings is not None and not heard),
        'alternative_needed': alternative_needed,
        'outside_target_age': outside,
        'all_checks_passed': int(result.get('status') == 'ok'),
        'other_warnings': other_warnings,
        'interaction_or_duplicate': interaction,
        'dose_ready': int(result.get('pad_entry') is not None),
        'form_hard_for_child': hard_form,
    }
    return [values[name] for name in FEATURES], details


def relevance_policy(features):
    """Provisional relevance label 0-5 used to train the model until the doctor's own rankings
    replace it (ml/train_ranker.py --doctor-labels). Blocked medicines are labelled 0 by the caller.

    Guideline priority sets the base; treating the illness itself outweighs relieving a reported
    symptom, which outweighs an unreported one; a needed alternative takes the blocked first-line
    medicine's place; age-group mismatch, duplicates/interactions, hard forms and warnings lower it."""
    f = dict(zip(FEATURES, features))
    score = 3 if f['first_line'] else 1 if f['optional_use'] else 2
    score += 2 * f['core_treatment'] + f['symptom_heard'] - 2 * f['symptom_not_heard']
    if f['alternative_needed']:
        score = max(score, 5)  # the first-line treatment is blocked, so the alternative takes its place
    score -= 2 * f['outside_target_age'] + 2 * f['interaction_or_duplicate'] + f['form_hard_for_child']
    score -= 1 if f['other_warnings'] >= 2 else 0
    return max(0, min(5, score))


# ─── Plain-language explanation ────────────────────────────────────────────────

_LABELS = None


def _symptom_labels(codes):
    global _LABELS
    if _LABELS is None:
        from .voice_scope import LABELS
        _LABELS = LABELS
    return ', '.join(_LABELS.get(code, code.replace('_', ' ')) for code in codes)


def feature_text(name, value, details, condition_label):
    """What a feature value means for this medicine, in one short phrase. None when the feature is
    absent and its absence says nothing specific (those contributions are grouped together)."""
    if value:
        return {
            'first_line': f'First-line choice for {condition_label}',
            'optional_use': 'Optional add-on medicine',
            'core_treatment': f'Treats {condition_label} itself, not only symptoms',
            'symptom_heard': f'Targets symptoms the patient reported ({_symptom_labels(details["heard"])})',
            'symptom_not_heard': f'Its target symptoms were not reported ({_symptom_labels(details["targets"][:3])})',
            'alternative_needed': f'Needed as an alternative: {details.get("replaces", "the first-line medicine")} is blocked',
            'outside_target_age': f'Mainly for {details.get("target_age", "another age group")}; this patient is outside it',
            'all_checks_passed': 'Passed every safety check',
            'other_warnings': f'{value} safety warning{"s" if value != 1 else ""} to review',
            'interaction_or_duplicate': 'Interaction or duplicate with the patient\'s medicines',
            'dose_ready': 'Dose calculated for this patient',
            'form_hard_for_child': 'Only tablets, capsules or inhaler: hard for a young child',
        }[name]
    return {
        'first_line': 'Not a first-line choice',
        'core_treatment': 'Relieves symptoms only',
        'all_checks_passed': 'Not every safety check passed',
        'dose_ready': 'Dose not calculated yet (age or weight missing)',
    }.get(name)


def _display_contrib(result):
    """Contributions per factor as shown to the doctor. The two symptom features describe one fact
    (were its target symptoms reported or not), so their contributions are shown together."""
    contrib = dict(result['_contrib'])
    if result['_values']['symptom_heard']:
        contrib['symptom_heard'] += contrib.pop('symptom_not_heard')
    elif result['_values']['symptom_not_heard']:
        contrib['symptom_not_heard'] += contrib.pop('symptom_heard')
    return contrib


def _factors(result, condition_label):
    """Feature contributions as plain-language factors, largest first. Absent features without a
    specific meaning are grouped: positive ones mean 'nothing else lowered it'."""
    factors, rest_up, rest_down = [], 0.0, 0.0
    for name, value in _display_contrib(result).items():
        text = feature_text(name, result['_values'][name], result['_details'], condition_label)
        if text is None:
            if value > 0:
                rest_up += value
            else:
                rest_down += value
        elif abs(value) >= 0.02:
            factors.append({'feature': name, 'text': text, 'impact': round(value, 2)})
    if rest_up >= 0.02:
        factors.append({'feature': 'nothing_else_against', 'text': 'Nothing else counted against it',
                        'impact': round(rest_up, 2)})
    if rest_down <= -0.02:
        factors.append({'feature': 'other_small_factors', 'text': 'Other small factors', 'impact': round(rest_down, 2)})
    return sorted(factors, key=lambda item: -abs(item['impact']))


# ─── Model ─────────────────────────────────────────────────────────────────────

@lru_cache(maxsize=1)
def load_ranker():
    """(booster, meta) for the trained ranking model, or None if it is missing or unreadable."""
    try:
        import xgboost
        booster = xgboost.Booster()
        booster.load_model(str(MODEL_PATH))
        meta = json.loads(META_PATH.read_text(encoding='utf-8'))
        if tuple(meta.get('features', ())) != FEATURES:
            return None
        return booster, meta
    except Exception:  # a missing or broken model must not break screening; guideline order is used
        return None


def model_info():
    """Model facts for the response (shown only in "AI Explanation"), or None."""
    loaded = load_ranker()
    if loaded is None:
        return None
    meta = loaded[1]
    return {key: meta.get(key) for key in ('version', 'model', 'trained_at', 'label_source', 'scenarios', 'metrics')}


def _confidence(gap):
    return 'clear' if gap >= 1.0 else 'moderate' if gap >= 0.35 else 'close'


def _compare(upper, lower, condition_label):
    """Main reasons ``upper`` scores higher than ``lower``: the features whose contribution differs most."""
    differences = []
    upper_contrib, lower_contrib = _display_contrib(upper), _display_contrib(lower)
    for name in FEATURES:
        diff = upper_contrib.get(name, 0.0) - lower_contrib.get(name, 0.0)
        if diff <= 0.05 or upper['_values'][name] == lower['_values'][name]:
            continue  # same feature value: the difference comes from tree interactions, not this factor
        # Explain with the medicine the feature describes: a strength of the upper one, or a
        # drawback of the lower one.
        if name == 'symptom_heard' and not upper['_values'][name]:
            continue  # shown through symptom_not_heard of the lower medicine instead
        if upper['_values'][name] and MONOTONE[name] > 0:
            text = feature_text(name, upper['_values'][name], upper['_details'], condition_label)
        elif lower['_values'][name] and MONOTONE[name] < 0:
            text = f"{lower['name']}: {feature_text(name, lower['_values'][name], lower['_details'], condition_label)[0].lower()}" \
                   f"{feature_text(name, lower['_values'][name], lower['_details'], condition_label)[1:]}"
        else:
            text = feature_text(name, lower['_values'][name], lower['_details'], condition_label)
            if text is None:
                continue
            text = f"{lower['name']}: {text[0].lower()}{text[1:]}"
        differences.append((diff, text))
    differences.sort(key=lambda item: -item[0])
    return [{'text': text, 'impact': round(diff, 2)} for diff, text in differences[:3]]


def rank_results(condition_code, results, facts, findings=None):
    """Order screened candidates: safety gate first, then the model score. Adds ``ranking`` to each
    result with its score and explanation. Without a model the given (guideline) order is kept."""
    loaded = load_ranker()
    if loaded is None or not results:
        return results
    import numpy as np
    import xgboost
    booster, meta = loaded
    condition_label = load_formulary()['conditions'][condition_code]['label']
    rows, details = [], []
    for result in results:
        values, extra = candidate_features(condition_code, result, results, facts, findings)
        rows.append(values)
        details.append(extra)
    matrix = xgboost.DMatrix(np.array(rows, dtype=float), feature_names=list(FEATURES))
    margins = booster.predict(matrix, output_margin=True)
    contribs = booster.predict(matrix, pred_contribs=True)
    for result, values, extra, margin, contrib in zip(results, rows, details, margins, contribs):
        result['_values'] = dict(zip(FEATURES, values))
        result['_details'] = extra
        result['_contrib'] = {name: float(c) for name, c in zip(FEATURES, contrib[:-1])}
        result['_margin'] = float(margin)
        result['_bias'] = float(contrib[-1])

    # Safety gate: blocked (and unrecognised) medicines after the usable ones, whatever the score.
    gate = {'ok': 0, 'caution': 0, 'unrecognised': 1, 'blocked': 2}
    results.sort(key=lambda r: (gate[r['status']], -r['_margin']))
    for rank, result in enumerate(results, start=1):
        result['rank'] = rank
    usable = [r for r in results if gate[r['status']] == 0]
    for result in results:
        ranking = {
            'method': 'ml', 'score': round(result['_margin'], 2),
            'baseline': round(result['_bias'], 2), 'factors': _factors(result, condition_label),
            'gated': gate[result['status']] != 0, 'vs_next': None, 'vs_previous': None, 'confidence': None,
        }
        if not ranking['gated']:
            position = usable.index(result)
            if position + 1 < len(usable):
                lower = usable[position + 1]
                gap = result['_margin'] - lower['_margin']
                ranking['vs_next'] = {'name': lower['name'], 'rank': lower['rank'], 'gap': round(gap, 2),
                                      'reasons': _compare(result, lower, condition_label)}
                ranking['confidence'] = _confidence(gap)
            if position > 0:
                upper = usable[position - 1]
                ranking['vs_previous'] = {'name': upper['name'], 'rank': upper['rank'],
                                          'gap': round(upper['_margin'] - result['_margin'], 2),
                                          'reasons': _compare(upper, result, condition_label)}
        result['ranking'] = ranking
    for result in results:
        for key in ('_values', '_details', '_contrib', '_margin', '_bias'):
            del result[key]
    return results
