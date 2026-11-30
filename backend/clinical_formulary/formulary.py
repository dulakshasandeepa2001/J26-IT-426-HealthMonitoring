"""Load, validate and query the six-condition formulary.

The formulary is a versioned JSON file, not database rows, so every change is
reviewed in version control. It is validated on load: a malformed file raises
FormularyError instead of silently producing wrong medicine rules.

Band semantics used by dose rules:
  * age:    min_age_months <= age < max_age_months
  * weight: min_weight_kg < weight <= max_weight_kg by default;
            "min_weight_inclusive": true makes the lower bound >=,
            "max_weight_exclusive": true makes the upper bound <.
"""

import hashlib
import json
import re
from functools import lru_cache
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parent / 'data' / 'six_condition_formulary.json'
CONDITIONS = ('influenza', 'chickenpox', 'measles', 'mumps', 'viral_conjunctivitis', 'viral_gastroenteritis')
ROUTES = {'oral', 'topical', 'inhalation', 'nasal', 'ophthalmic'}
DOSE_TYPES = {'fixed', 'per_kg', 'instruction'}
UNITS = {'mg', 'IU'}
SEVERITIES = {'block', 'warning'}
PRIORITIES = {1, 2, 3}
# Patient conditions confirmed in Step 2 (prescription_context.reported_conditions).
PATIENT_CONDITIONS = {'asthma_copd', 'pregnancy', 'kidney_disease', 'liver_disease'}


class FormularyError(ValueError):
    """The formulary file is malformed or internally inconsistent."""


def _number(value, field, problems, *, allow_none=True, minimum=0):
    if value is None:
        if not allow_none:
            problems.append(f'{field} is required')
        return
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value < minimum:
        problems.append(f'{field} must be a number >= {minimum}')


def _validate_rule(rule, where, problems):
    for key in ('min_age_months', 'max_age_months', 'min_weight_kg', 'max_weight_kg'):
        _number(rule.get(key), f'{where}.{key}', problems)
    if rule.get('min_age_months') is None:
        problems.append(f'{where}.min_age_months is required')
    lo, hi = rule.get('min_age_months'), rule.get('max_age_months')
    if isinstance(lo, (int, float)) and isinstance(hi, (int, float)) and hi <= lo:
        problems.append(f'{where}: max_age_months must be greater than min_age_months')
    wlo, whi = rule.get('min_weight_kg'), rule.get('max_weight_kg')
    if isinstance(wlo, (int, float)) and isinstance(whi, (int, float)) and whi <= wlo:
        problems.append(f'{where}: max_weight_kg must be greater than min_weight_kg')
    if not isinstance(rule.get('text'), str) or not rule['text'].strip():
        problems.append(f'{where}.text is required')
    dose_type = rule.get('dose_type')
    if dose_type not in DOSE_TYPES:
        problems.append(f'{where}.dose_type must be one of {sorted(DOSE_TYPES)}')
        return
    if dose_type == 'instruction':
        return
    _number(rule.get('amount'), f'{where}.amount', problems, allow_none=False, minimum=0.000001)
    _number(rule.get('amount_min'), f'{where}.amount_min', problems, minimum=0.000001)
    if isinstance(rule.get('amount_min'), (int, float)) and isinstance(rule.get('amount'), (int, float)) \
            and rule['amount_min'] > rule['amount']:
        problems.append(f'{where}: amount_min cannot exceed amount')
    if rule.get('unit') not in UNITS:
        problems.append(f'{where}.unit must be one of {sorted(UNITS)}')
    if dose_type == 'per_kg':
        # A weight-based dose without a single-dose cap could exceed adult doses.
        _number(rule.get('max_single_dose'), f'{where}.max_single_dose', problems, allow_none=False, minimum=0.000001)
    for key in ('max_single_dose', 'interval_hours', 'doses_per_day', 'duration_days', 'max_daily_amount', 'max_daily_per_kg'):
        _number(rule.get(key), f'{where}.{key}', problems)


def validate(data):
    """Return a list of problems; an empty list means the formulary is usable."""
    problems = []
    if not isinstance(data, dict):
        return ['formulary must be a JSON object']
    for key in ('schema_version', 'version', 'status', 'allergy_groups', 'medicines', 'conditions'):
        if key not in data:
            problems.append(f'missing top-level key: {key}')
    if problems:
        return problems
    groups, medicines, conditions = data['allergy_groups'], data['medicines'], data['conditions']

    for code, group in groups.items():
        terms = group.get('terms')
        if not group.get('label') or not isinstance(terms, list) or not terms:
            problems.append(f'allergy group {code} needs a label and terms')
        elif any(not isinstance(t, str) or t != t.strip().lower() for t in terms):
            problems.append(f'allergy group {code}: terms must be lowercase trimmed strings')

    for med_id, med in medicines.items():
        where = f'medicine {med_id}'
        for key in ('name', 'route', 'role', 'ingredients', 'classes', 'allergy_groups', 'dose_rules', 'sources'):
            if key not in med:
                problems.append(f'{where}: missing {key}')
        if med.get('route') not in ROUTES:
            problems.append(f'{where}: route must be one of {sorted(ROUTES)}')
        for group in med.get('allergy_groups', []):
            if group not in groups:
                problems.append(f'{where}: unknown allergy group {group}')
        if not med.get('sources'):
            problems.append(f'{where}: at least one source is required')
        _number(med.get('min_age_months'), f'{where}.min_age_months', problems, allow_none=False)
        _number(med.get('max_age_months'), f'{where}.max_age_months', problems)
        rules = med.get('dose_rules', [])
        if not med.get('reference_only') and not rules:
            problems.append(f'{where}: candidate medicines need at least one dose rule')
        for index, rule in enumerate(rules):
            _validate_rule(rule, f'{where}.dose_rules[{index}]', problems)
            if isinstance(rule.get('min_age_months'), (int, float)) and isinstance(med.get('min_age_months'), (int, float)) \
                    and rule['min_age_months'] < med['min_age_months']:
                problems.append(f'{where}.dose_rules[{index}] starts below the medicine minimum age')
        for index, item in enumerate(med.get('interactions', [])):
            if item.get('severity') not in SEVERITIES or not item.get('with') or not item.get('note'):
                problems.append(f'{where}.interactions[{index}] needs with, note and severity block/warning')
        seen_conditions = set()
        for index, item in enumerate(med.get('condition_rules', [])):
            if item.get('condition') not in PATIENT_CONDITIONS or item.get('severity') not in SEVERITIES or not item.get('note'):
                problems.append(f'{where}.condition_rules[{index}] needs a known condition, note and severity block/warning')
            elif item['condition'] in seen_conditions:
                problems.append(f'{where}.condition_rules[{index}] repeats {item["condition"]}')
            seen_conditions.add(item.get('condition'))

    if set(conditions) != set(CONDITIONS):
        problems.append(f'conditions must be exactly {list(CONDITIONS)}')
    for code, condition in conditions.items():
        where = f'condition {code}'
        seen = set()
        if not condition.get('candidates'):
            problems.append(f'{where}: needs candidates')
        for candidate in condition.get('candidates', []):
            med_id = candidate.get('medicine')
            if med_id not in medicines:
                problems.append(f'{where}: unknown medicine {med_id}')
            elif medicines[med_id].get('reference_only'):
                problems.append(f'{where}: reference-only medicine {med_id} cannot be a candidate')
            if med_id in seen:
                problems.append(f'{where}: duplicate candidate {med_id}')
            seen.add(med_id)
            if candidate.get('priority') not in PRIORITIES:
                problems.append(f'{where}: {med_id} priority must be 1, 2 or 3')
        known_classes = {cls for med in medicines.values() for cls in med.get('classes', [])}
        for exclusion in condition.get('exclusions', []):
            if exclusion.get('class') not in known_classes:
                problems.append(f'{where}: exclusion class {exclusion.get("class")} is not used by any medicine')
            if exclusion.get('severity') not in SEVERITIES or not exclusion.get('reason'):
                problems.append(f'{where}: exclusions need severity block/warning and a reason')
        for key in ('advice', 'red_flags', 'sources'):
            if not condition.get(key):
                problems.append(f'{where}: {key} is required')
    return problems


def content_hash(data):
    canonical = json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()


@lru_cache(maxsize=1)
def load_formulary():
    """Load and validate the formulary once per process."""
    data = json.loads(DATA_PATH.read_text(encoding='utf-8'))
    problems = validate(data)
    if problems:
        raise FormularyError('Formulary is invalid: ' + '; '.join(problems[:20]))
    return data


def formulary_version():
    data = load_formulary()
    return {'version': data['version'], 'status': data['status'], 'content_hash': content_hash(data)}


def _in_weight_band(rule, weight_kg):
    low, high = rule.get('min_weight_kg'), rule.get('max_weight_kg')
    if low is not None:
        if rule.get('min_weight_inclusive') and weight_kg < low:
            return False
        if not rule.get('min_weight_inclusive') and weight_kg <= low:
            return False
    if high is not None:
        if rule.get('max_weight_exclusive') and weight_kg >= high:
            return False
        if not rule.get('max_weight_exclusive') and weight_kg > high:
            return False
    return True


def match_dose_rule(medicine, age_months, weight_kg=None):
    """Find the dose rule for a patient.

    Returns (status, rule) where status is one of:
      'matched'       - exactly one rule applies
      'age_unknown'   - no age was given; nothing can be selected
      'below_minimum' / 'above_maximum' - outside the medicine's age scope
      'needs_weight'  - the age band is weight-dependent and no weight was given
      'no_rule'       - no rule covers this age/weight (for example ondansetron under 8 kg)
    """
    if age_months is None:
        return 'age_unknown', None
    if age_months < medicine['min_age_months']:
        return 'below_minimum', None
    if medicine.get('max_age_months') is not None and age_months >= medicine['max_age_months']:
        return 'above_maximum', None
    by_age = [rule for rule in medicine['dose_rules']
              if rule['min_age_months'] <= age_months
              and (rule.get('max_age_months') is None or age_months < rule['max_age_months'])]
    if not by_age:
        return 'no_rule', None
    weighted = [rule for rule in by_age if rule.get('min_weight_kg') is not None or rule.get('max_weight_kg') is not None]
    if weighted and weight_kg is None:
        return 'needs_weight', None
    matches = [rule for rule in by_age if weight_kg is None or _in_weight_band(rule, weight_kg)]
    if len(matches) == 1:
        return 'matched', matches[0]
    if not matches:
        return 'no_rule', None
    raise FormularyError(f'{medicine["name"]}: overlapping dose rules for age {age_months} months, weight {weight_kg} kg')


def _normalise(text):
    return ' ' + re.sub(r'[^a-z0-9\']+', ' ', str(text).casefold()).strip() + ' '


def allergy_groups_for(allergy_text):
    """Allergy groups whose terms appear (as whole words) in a recorded allergy."""
    data = load_formulary()
    text = _normalise(allergy_text)
    return sorted(code for code, group in data['allergy_groups'].items()
                  if any(_normalise(term) in text for term in group['terms']))


def condition_candidates(condition_code):
    """Candidate medicines for a condition, with their full formulary entries."""
    data = load_formulary()
    condition = data['conditions'].get(condition_code)
    if condition is None:
        return None
    return [{**candidate, 'entry': data['medicines'][candidate['medicine']]} for candidate in condition['candidates']]
