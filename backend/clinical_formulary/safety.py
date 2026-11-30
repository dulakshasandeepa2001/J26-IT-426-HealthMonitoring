"""Medicine safety screening against the clinical formulary.

Pure functions: no database access. The view builds PatientFacts from the
reviewed Step 2 record and passes it in. Every result lists each check that ran
and why, so the doctor can see the reasoning (the explainable part).

Checks, in order:
  1. allergy      - recorded allergies vs the medicine's allergy groups
  2. dose         - age scope, age/weight dose band and the calculated dose
  3. disease      - exclusions for the confirmed diagnosis (e.g. NSAIDs in chickenpox)
  4. conditions   - the patient's confirmed conditions (asthma, pregnancy, kidney, liver)
  5. interactions - with current medicines and the other medicines on this prescription
  6. duplicates   - same medicine or same group already taken or already prescribed

Severities: block (do not use), warning (doctor must consider), info, ok.
A result is 'blocked' if any check blocks, 'caution' if any warns, else 'ok'.
Unknown facts never count as safe: they produce warnings, not silence.
"""

from dataclasses import dataclass, field
from functools import lru_cache
import re

from prescription_context.reported_conditions import CONDITIONS as CONDITION_LABELS
from .formulary import allergy_groups_for, load_formulary, match_dose_rule

SEVERITY_ORDER = {'block': 3, 'warning': 2, 'info': 1, 'ok': 0}
STATUS_ORDER = {'ok': 0, 'caution': 1, 'unrecognised': 2, 'blocked': 3}
CHECKS = ('allergy', 'dose', 'disease', 'conditions', 'interactions', 'duplicates')
# Pregnancy rules are skipped for young children (sex is not recorded, so no other filter).
PREGNANCY_MIN_AGE_MONTHS = 120
# Common local and international brand names -> formulary medicine.
BRANDS = {
    'panadol': 'paracetamol', 'calpol': 'paracetamol', 'tylenol': 'paracetamol', 'acetaminophen': 'paracetamol',
    'tamiflu': 'oseltamivir', 'relenza': 'zanamivir', 'xofluza': 'baloxavir',
    'zovirax': 'acyclovir', 'aciclovir': 'acyclovir', 'valtrex': 'valacyclovir', 'valaciclovir': 'valacyclovir',
    'piriton': 'chlorphenamine', 'chlorpheniramine': 'chlorphenamine',
    'brufen': 'ibuprofen', 'nurofen': 'ibuprofen', 'advil': 'ibuprofen', 'motrin': 'ibuprofen',
    'zofran': 'ondansetron', 'imodium': 'loperamide', 'disprin': 'aspirin', 'pepto bismol': 'bismuth_subsalicylate',
    'jeevanee': 'ors', 'oral rehydration': 'ors', 'oral rehydration salts': 'ors',
    'calamine': 'calamine_lotion', 'retinol': 'vitamin_a', 'carmellose': 'cmc_eye_drops',
    'carboxymethylcellulose': 'cmc_eye_drops', 'hypromellose': 'hypromellose_eye_drops',
    'normal saline drops': 'saline_nasal_drops', 'saline nasal drops': 'saline_nasal_drops',
    'zinc sulfate': 'zinc', 'zinc sulphate': 'zinc',
}


@dataclass(frozen=True)
class PatientFacts:
    age_months: int | None = None
    weight_kg: float | None = None
    allergy_status: str = 'unknown'          # confirmed | none | unknown
    allergies: tuple = ()
    medicine_status: str = 'unknown'         # confirmed | none | unknown
    current_medicines: tuple = ()
    conditions: dict = field(default_factory=dict)  # code -> yes | no | unknown


def _norm(text):
    return ' ' + re.sub(r"[^a-z0-9']+", ' ', str(text).casefold()).strip() + ' '


def _has_term(text, term):
    return _norm(term) in _norm(text)


@lru_cache(maxsize=1)
def _aliases():
    meds = load_formulary()['medicines']
    aliases = {}
    for med_id, med in meds.items():
        aliases[med_id.replace('_', ' ')] = med_id
        aliases[med['name'].casefold()] = med_id
        if len(med['ingredients']) == 1:
            aliases[med['ingredients'][0].casefold()] = med_id
    aliases.update(BRANDS)
    # Longest alias first so "zinc sulfate" wins over a shorter overlapping name.
    return sorted(aliases.items(), key=lambda item: -len(item[0]))


def identify_medicine(text):
    """Formulary medicine id for a free-text name or id, or None."""
    if not isinstance(text, str) or not text.strip():
        return None
    meds = load_formulary()['medicines']
    if text in meds:
        return text
    for alias, med_id in _aliases():
        if _has_term(text, alias):
            return med_id
    return None


def _finding(check, severity, message, evidence=None):
    item = {'check': check, 'severity': severity, 'message': message}
    if evidence:
        item['evidence'] = evidence
    return item


def _round(value):
    return round(value, 1) if value % 1 else int(value)


def compute_dose(rule, weight_kg):
    """Calculated dose for one matched rule, or None if a per-kg dose has no weight."""
    if rule['dose_type'] == 'instruction':
        return {'type': 'instruction', 'text': rule['text']}
    unit = rule['unit']
    dose = {'type': rule['dose_type'], 'unit': unit, 'text': rule['text'], 'capped': False,
            'interval_hours': rule.get('interval_hours'), 'doses_per_day': rule.get('doses_per_day'),
            'duration_days': rule.get('duration_days')}
    if rule['dose_type'] == 'per_kg':
        if weight_kg is None:
            return None
        single = rule['amount'] * weight_kg
        cap = rule['max_single_dose']
        dose['capped'] = single > cap
        dose['single_dose'] = _round(min(single, cap))
        dose['basis'] = f"{rule['amount']} {unit}/kg x {_round(weight_kg)} kg"
        if rule.get('amount_min'):
            dose['single_dose_min'] = _round(min(rule['amount_min'] * weight_kg, cap))
    else:
        dose['single_dose'] = rule['amount']
        if rule.get('amount_min'):
            dose['single_dose_min'] = rule['amount_min']
    daily = [value for value in (
        rule.get('max_daily_amount'),
        rule['max_daily_per_kg'] * weight_kg if rule.get('max_daily_per_kg') and weight_kg is not None else None,
    ) if value is not None]
    if daily:
        dose['max_daily'] = _round(min(daily))
    return dose


def _age_text(months):
    return f'{months // 12} y {months % 12} m' if months >= 12 else f'{months} months'


def _check_allergy(med_id, med, name, facts):
    if facts.allergy_status == 'none':
        return [_finding('allergy', 'ok', 'No known drug allergies (confirmed for this visit).')]
    if facts.allergy_status != 'confirmed':
        return [_finding('allergy', 'warning', 'Allergy status is not established, so allergies could not be checked.')]
    med_groups = set(med.get('allergy_groups', []) if med else []) | set(allergy_groups_for(name))
    names = {name} | ({med['name'], *med['ingredients'], med_id.replace('_', ' ')} if med else set())
    groups = load_formulary()['allergy_groups']
    findings = []
    for allergy in facts.allergies:
        shared = med_groups & set(allergy_groups_for(allergy))
        direct = any(_has_term(allergy, item) for item in names)
        if shared or direct:
            label = ', '.join(groups[g]['label'] for g in sorted(shared)) or 'the same medicine'
            findings.append(_finding('allergy', 'block', f'Recorded allergy "{allergy}" matches {label}.', allergy))
    return findings or [_finding('allergy', 'ok', 'No match with the recorded allergies.')]


def _check_dose(med, facts):
    if med is None:
        return [_finding('dose', 'warning', 'Not in the formulary: dose and age limits cannot be checked.')], None, False
    if med.get('reference_only'):
        return [_finding('dose', 'warning', 'Reference-only entry: no dose is encoded in the formulary.')], None, False
    status, rule = match_dose_rule(med, facts.age_months, facts.weight_kg)
    if status == 'age_unknown':
        return [_finding('dose', 'warning', 'Age is not recorded, so the age limit and dose could not be checked.')], None, False
    age = _age_text(facts.age_months)
    if status == 'below_minimum':
        return [_finding('dose', 'block', f'Patient ({age}) is below the minimum age ({_age_text(med["min_age_months"])}).')], None, False
    if status == 'above_maximum':
        return [_finding('dose', 'block', f'Patient ({age}) is above the age range ({_age_text(med["max_age_months"])} maximum).')], None, False
    if status == 'needs_weight':
        return [_finding('dose', 'warning', 'The dose depends on weight. Enter the weight to calculate it.')], None, True
    if status == 'no_rule':
        weight = f', {_round(facts.weight_kg)} kg' if facts.weight_kg is not None else ''
        return [_finding('dose', 'warning', f'No encoded dose for {age}{weight}: doctor decision.')], None, False
    dose = compute_dose(rule, facts.weight_kg)
    if dose is None:
        return [_finding('dose', 'warning', 'The dose is per kg. Enter the weight to calculate it.')], None, True
    message = f'Dose for {age}' + (f', {_round(facts.weight_kg)} kg' if facts.weight_kg is not None else '') + f': {rule["text"]}'
    findings = [_finding('dose', 'ok', message)]
    if dose.get('capped'):
        findings.append(_finding('dose', 'info', f'Weight-based dose capped at the maximum single dose ({rule["max_single_dose"]} {rule["unit"]}).'))
    return findings, dose, False


def _check_disease(med, condition_code, facts):
    if not condition_code or med is None:
        return []
    condition = load_formulary()['conditions'][condition_code]
    findings = []
    for exclusion in condition.get('exclusions', []):
        if exclusion['class'] not in med['classes']:
            continue
        low, high = exclusion.get('min_age_months'), exclusion.get('max_age_months')
        if low is None and high is None:
            findings.append(_finding('disease', exclusion['severity'], exclusion['reason']))
        elif facts.age_months is None:
            findings.append(_finding('disease', 'warning', f'Age unknown; applies to some ages: {exclusion["reason"]}'))
        elif (low is None or facts.age_months >= low) and (high is None or facts.age_months < high):
            findings.append(_finding('disease', exclusion['severity'], exclusion['reason']))
    return findings or [_finding('disease', 'ok', f'No exclusion for {condition["label"]}.')]


def _check_conditions(med, facts):
    if med is None:
        return []
    findings = []
    for rule in med.get('condition_rules', []):
        if rule['condition'] == 'pregnancy' and facts.age_months is not None and facts.age_months < PREGNANCY_MIN_AGE_MONTHS:
            continue
        label = CONDITION_LABELS[rule['condition']]
        value = facts.conditions.get(rule['condition'], 'unknown')
        if value == 'yes':
            findings.append(_finding('conditions', rule['severity'], rule['note'], label))
        elif value != 'no' and rule['severity'] == 'block':
            findings.append(_finding('conditions', 'warning', f'{label} status is unknown. Confirm it: {rule["note"]}', label))
    return findings or [_finding('conditions', 'ok', 'No conflict with the confirmed medical conditions.')]


def _check_interactions(med_id, med, name, facts, others):
    meds = load_formulary()['medicines']
    findings = []
    sources = [('current', text) for text in facts.current_medicines] if facts.medicine_status == 'confirmed' else []
    sources += [('selected', text) for text in others]
    own_names = [name] + ([med['name'], *med['ingredients']] if med else [])
    for source, text in sources:
        where = 'current medicine' if source == 'current' else 'also on this prescription'
        for item in (med or {}).get('interactions', []):
            term = next((term for term in item['with'] if _has_term(text, term)), None)
            if term:
                findings.append(_finding('interactions', item['severity'], f'{text} ({where}): {item["note"]}', text))
        other_id = identify_medicine(text)
        if other_id and other_id != med_id:
            # The other medicine's own interaction list, checked the other way round.
            for item in meds[other_id].get('interactions', []):
                if any(_has_term(own, term) for own in own_names for term in item['with']):
                    findings.append(_finding('interactions', item['severity'], f'{text} ({where}): {item["note"]}', text))
    if facts.medicine_status == 'unknown':
        findings.append(_finding('interactions', 'warning', 'Current medicines are not established, so interactions could not be fully checked.'))
    unique = list({(f['severity'], f['message']): f for f in findings}.values())
    return unique or [_finding('interactions', 'ok', 'No interaction found with current or co-prescribed medicines.')]


def _check_duplicates(med_id, med, name, facts, others):
    meds = load_formulary()['medicines']
    own_groups = set(med.get('allergy_groups', []) if med else []) | set(allergy_groups_for(name))
    own_ingredients = set(med['ingredients']) if med else set()
    findings = []
    sources = [('current', text) for text in facts.current_medicines] if facts.medicine_status == 'confirmed' else []
    sources += [('selected', text) for text in others]
    for source, text in sources:
        where = 'already taking' if source == 'current' else 'already on this prescription'
        other_id = identify_medicine(text)
        other = meds.get(other_id) if other_id else None
        other_groups = set(other.get('allergy_groups', [])) if other else set()
        other_groups |= set(allergy_groups_for(text))
        if (med_id and other_id == med_id) or (other and own_ingredients & set(other['ingredients'])):
            findings.append(_finding('duplicates', 'warning', f'Same medicine or ingredient: {text} ({where}).', text))
        elif own_groups & other_groups:
            findings.append(_finding('duplicates', 'warning', f'Same medicine group as {text} ({where}): avoid doubling up.', text))
    return findings or [_finding('duplicates', 'ok', 'No duplicate therapy.')]


_TIMES = {1: 'Once daily', 2: 'Twice daily', 3: 'Three times daily', 4: 'Four times daily'}


def _amount(value, unit):
    return f'{value:,} {unit}' if isinstance(value, int) else f'{value} {unit}'


def pad_entry(med, dose):
    """Prescription-pad wording for a calculated dose. The doctor can still edit every field."""
    if med is None or dose is None:
        return None
    if dose['type'] == 'instruction':
        return {'dosage': 'As directed', 'frequency': 'See instructions', 'duration': 'As needed', 'instructions': dose['text']}
    unit = dose['unit']
    single = dose['single_dose']
    dosage = (f"{_amount(dose['single_dose_min'], unit)} - {_amount(single, unit)}" if dose.get('single_dose_min') not in (None, single)
              else _amount(single, unit))
    per_day, interval = dose.get('doses_per_day'), dose.get('interval_hours')
    if per_day in _TIMES and interval:
        frequency = f'{_TIMES[per_day]} (every {interval} hours)'
    elif interval:
        frequency = f'Every {interval} hours'
    elif per_day in _TIMES:
        frequency = _TIMES[per_day]
    else:
        frequency = 'Single dose' if dose.get('duration_days') == 1 else 'As directed'
    duration = f"{dose['duration_days']} days" if dose.get('duration_days') and dose['duration_days'] > 1 \
        else '1 day' if dose.get('duration_days') == 1 else 'When needed'
    instructions = dose['text'].rstrip('.') + '.'
    if dose.get('max_daily'):
        instructions += f" Maximum {_amount(dose['max_daily'], unit)} in 24 hours."
    if dose.get('basis'):
        instructions += f" (Calculated: {dose['basis']}.)"
    return {'dosage': dosage, 'frequency': frequency, 'duration': duration, 'instructions': instructions}


def screen_medicine(medicine, facts, *, condition_code=None, others=(), candidate=None):
    """Screen one medicine (formulary id or free text) for one patient."""
    meds = load_formulary()['medicines']
    med_id = identify_medicine(medicine)
    med = meds.get(med_id) if med_id else None
    name = med['name'] if med else str(medicine).strip()[:200]
    findings = _check_allergy(med_id, med, name, facts)
    dose_findings, dose, needs_weight = _check_dose(med, facts)
    findings += dose_findings
    findings += _check_disease(med, condition_code, facts)
    findings += _check_conditions(med, facts)
    findings += _check_interactions(med_id, med, name, facts, others)
    findings += _check_duplicates(med_id, med, name, facts, others)
    if condition_code and med and candidate is None:
        findings.append(_finding('disease', 'info', f'Not a listed candidate for {load_formulary()["conditions"][condition_code]["label"]} (added by the doctor).'))
    worst = max(SEVERITY_ORDER[f['severity']] for f in findings)
    status = 'blocked' if worst == 3 else 'unrecognised' if med is None else 'caution' if worst == 2 else 'ok'
    checks = {check: max((f['severity'] for f in findings if f['check'] == check), key=SEVERITY_ORDER.get, default='not_applicable')
              for check in CHECKS}
    # Override policy: an allergy block is absolute; other blocks need a written doctor reason.
    allergy_block = checks['allergy'] == 'block'
    return {
        'input': medicine, 'medicine': med_id, 'name': name,
        'route': med['route'] if med else None, 'role': med['role'] if med else None,
        'products': med.get('products') if med else None,
        'candidate': candidate, 'status': status, 'needs_weight': needs_weight, 'dose': dose,
        'pad_entry': pad_entry(med, dose),
        'overridable': status == 'blocked' and not allergy_block,
        'checks': checks, 'findings': findings,
        # Evidence behind the rules, shown in "AI Explanation". Unverified sources are flagged, not hidden.
        'sources': [{'title': s.get('title', ''), 'url': s.get('url', ''), 'verified': bool(s.get('verified'))}
                    for s in (med.get('sources') or [])] if med else [],
    }


def screen_condition(condition_code, facts, *, selected=(), findings=None):
    """Screen every candidate for a condition and order them.

    With the trained ranking model (ranking.py): blocked last, the rest by the model score, each with
    its explanation. Without it: usable first, then by guideline priority. ``findings`` are the symptoms
    heard in the consultation (voice_scope codes), or None if there is no transcript."""
    condition = load_formulary()['conditions'][condition_code]
    results = []
    for index, candidate in enumerate(condition['candidates']):
        others = [text for text in selected if identify_medicine(text) != candidate['medicine']]
        meta = {key: candidate.get(key) for key in ('priority', 'purpose', 'when')}
        result = screen_medicine(candidate['medicine'], facts, condition_code=condition_code, others=others, candidate=meta)
        result['order'] = index
        results.append(result)
    results.sort(key=lambda r: (STATUS_ORDER[r['status']], r['candidate']['priority'], r['order']))
    for rank, result in enumerate(results, start=1):
        result['rank'] = rank
        del result['order']
    from .ranking import rank_results
    return rank_results(condition_code, results, facts, findings)
