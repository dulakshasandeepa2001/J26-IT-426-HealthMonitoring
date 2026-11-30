"""Train the medicine ranking model (XGBoost learning-to-rank) and evaluate it.

Data: synthetic consultations for the supported conditions (age, weight, allergies, current
medicines, medical conditions, symptoms heard, medicines already on the pad). Every candidate is
screened by the real safety engine (safety.py) and turned into features (ranking.py).

Labels: until the doctor's review is available, a written relevance policy
(ranking.relevance_policy) labels each candidate 0-5; blocked medicines are 0. Pass the doctor's
completed review sheet with --doctor-labels to train on the doctor's rankings for those cases.

Comparison on held-out consultations (split by consultation, so none appears in both sets):
  - rules only: the guideline order used before (safety status, then priority)
  - ML ranker: the trained model behind the same safety gate (the hybrid used in the app)
Metrics: NDCG@3 and top-1 agreement with the labels.

Run from backend/:
  ..\\.venv\\Scripts\\python.exe manage.py shell -c "from clinical_formulary.ml.train_ranker import main; main()"
"""

import csv
import datetime
import json
import math
import random
from pathlib import Path

import numpy as np
import xgboost
from sklearn.model_selection import GroupShuffleSplit

from clinical_formulary.formulary import formulary_version, load_formulary
from clinical_formulary.ranking import FEATURES, META_PATH, MODEL_PATH, MONOTONE, candidate_features, relevance_policy
from clinical_formulary.safety import PatientFacts, screen_medicine
from clinical_formulary.voice_scope import PROFILES

ML_DIR = Path(__file__).resolve().parent
REVIEW_SHEET = ML_DIR / 'doctor_review_sheet.csv'
VERSION = 'medicine-ranker-v1'
SEED = 426
REVIEW_SEED = 2026
ALLERGIES = ['penicillin', 'paracetamol', 'ibuprofen', 'aspirin', 'oseltamivir', 'acyclovir', 'chlorphenamine', 'zinc',
             'ondansetron', 'milk protein', 'calamine']
CURRENT = ['Panadol 500 mg', 'paracetamol', 'ibuprofen 400 mg', 'warfarin', 'metformin', 'salbutamol inhaler',
           'amlodipine', 'chlorphenamine', 'loperamide', 'ondansetron', 'omeprazole']
AGE_BANDS = [(6, 24), (24, 72), (72, 156), (156, 216), (216, 780), (780, 1020)]


def _weight(age_months, rng):
    years = age_months / 12
    base = 3.5 + years * 7 if years < 1 else 9 + (years - 1) * 2.6 if years < 13 else 45 + min(years - 13, 7) * 3 if years < 20 else 64
    return round(base * rng.uniform(0.85, 1.2), 1)


def make_scenario(rng, condition_code):
    """One synthetic consultation: patient facts, voice findings and medicines already on the pad."""
    low, high = rng.choice(AGE_BANDS)
    age = None if rng.random() < 0.05 else rng.randrange(low, high)
    adult = age is not None and age >= 216
    weight = None if (age is None or rng.random() < (0.45 if adult else 0.12)) else _weight(age, rng)
    allergy_roll = rng.random()
    allergy_status, allergies = ('none', ()) if allergy_roll < 0.6 else ('unknown', ()) if allergy_roll < 0.72 else (
        'confirmed', tuple(rng.sample(ALLERGIES, rng.choice([1, 1, 2]))))
    first_line_antiviral = {'influenza': 'oseltamivir', 'chickenpox': 'acyclovir'}.get(condition_code)
    if first_line_antiviral and rng.random() < 0.15:  # enough cases where the first-line antiviral is blocked
        allergy_status, allergies = 'confirmed', (first_line_antiviral,)
    medicine_roll = rng.random()
    medicine_status, current = ('none', ()) if medicine_roll < 0.6 else ('unknown', ()) if medicine_roll < 0.72 else (
        'confirmed', tuple(rng.sample(CURRENT, rng.choice([1, 1, 2]))))
    conditions = {}
    for code in ('asthma_copd', 'kidney_disease', 'liver_disease'):
        roll = rng.random()
        conditions[code] = 'yes' if roll < 0.08 else 'no' if roll < 0.78 else 'unknown'
    childbearing = age is not None and 216 <= age < 540
    conditions['pregnancy'] = ('yes' if rng.random() < 0.08 else 'no') if childbearing else 'no'
    weights = PROFILES[condition_code]['weights']
    findings = None if rng.random() < 0.08 else {f for f, w in weights.items() if rng.random() < (0.7 if w >= 2 else 0.35)}
    if findings is not None and rng.random() < 0.15:  # a symptom from another condition, as in real talk
        other = rng.choice([c for c in PROFILES if c != condition_code])
        findings.add(rng.choice(list(PROFILES[other]['weights'])))
    facts = PatientFacts(age_months=age, weight_kg=weight, allergy_status=allergy_status, allergies=allergies,
                         medicine_status=medicine_status, current_medicines=current, conditions=conditions)
    candidates = load_formulary()['conditions'][condition_code]['candidates']
    selected = [rng.choice(candidates)['medicine']] if rng.random() < 0.12 else []
    return {'condition': condition_code, 'facts': facts, 'findings': findings, 'selected': selected}


def screen_scenario(scenario):
    """Screen every candidate (exactly as the app does) and return results with features."""
    condition_code, facts = scenario['condition'], scenario['facts']
    results = []
    for index, candidate in enumerate(load_formulary()['conditions'][condition_code]['candidates']):
        others = [m for m in scenario['selected'] if m != candidate['medicine']]
        meta = {key: candidate.get(key) for key in ('priority', 'purpose', 'when')}
        result = screen_medicine(candidate['medicine'], facts, condition_code=condition_code, others=others, candidate=meta)
        result['order'] = index
        results.append(result)
    for result in results:
        result['features'], result['details'] = candidate_features(condition_code, result, results, facts, scenario['findings'])
        result['label'] = 0 if result['status'] == 'blocked' else relevance_policy(result['features'])
    return results


def build(count, seed):
    rng = random.Random(seed)
    conditions = list(load_formulary()['conditions'])
    return [make_scenario(rng, conditions[i % len(conditions)]) for i in range(count)]


def ndcg_at(labels_in_order, k=3):
    gains = lambda values: sum((2 ** v - 1) / math.log2(i + 2) for i, v in enumerate(values[:k]))
    ideal = gains(sorted(labels_in_order, reverse=True))
    return 1.0 if ideal == 0 else gains(labels_in_order) / ideal


def evaluate(groups, order_fn):
    """Mean NDCG@3 and top-1 agreement for an ordering function over held-out consultations."""
    ndcg, top1 = [], []
    for results in groups:
        ordered = order_fn(results)
        labels = [r['label'] for r in ordered]
        ndcg.append(ndcg_at(labels))
        top1.append(labels[0] == max(labels))
    return {'ndcg_at_3': round(float(np.mean(ndcg)), 4), 'top1_agreement': round(float(np.mean(top1)), 4)}


def rules_order(results):
    order = {'ok': 0, 'caution': 1, 'unrecognised': 2, 'blocked': 3}
    return sorted(results, key=lambda r: (order[r['status']], r['candidate']['priority'], r['order']))


def model_order(booster):
    gate = {'ok': 0, 'caution': 0, 'unrecognised': 1, 'blocked': 2}

    def order(results):
        scores = booster.predict(xgboost.DMatrix(np.array([r['features'] for r in results], dtype=float),
                                                 feature_names=list(FEATURES)), output_margin=True)
        paired = sorted(zip(results, scores), key=lambda item: (gate[item[0]['status']], -item[1]))
        return [result for result, _ in paired]
    return order


def apply_doctor_labels(groups, path):
    """Replace policy labels with the doctor's ranks for the reviewed consultations (rank 1 = best)."""
    with open(path, encoding='utf-8-sig') as handle:
        rows = [row for row in csv.DictReader(handle) if (row.get('doctor_rank') or '').strip()]
    ranks = {(int(row['case']), row['medicine_id']): int(row['doctor_rank']) for row in rows}
    used = 0
    for case, results in enumerate(groups, start=1):
        size = len(results)
        for result in results:
            rank = ranks.get((case, result['medicine']))
            if rank is not None:
                result['label'] = max(0, min(5, round(5 * (size - rank) / max(1, size - 1))))
                used += 1
    return used


def write_review_sheet(groups, booster):
    """Cases for the doctor to rank (rank 1 = best). Feed the filled sheet back with --doctor-labels."""
    order = model_order(booster)
    with REVIEW_SHEET.open('w', encoding='utf-8-sig', newline='') as handle:
        writer = csv.writer(handle)
        writer.writerow(['case', 'condition', 'age', 'weight_kg', 'allergies', 'current_medicines', 'conditions_yes',
                         'symptoms_heard', 'medicine_id', 'medicine', 'safety_status', 'model_rank', 'doctor_rank', 'doctor_note'])
        for case, results in enumerate(groups, start=1):
            first = results[0]
            facts, scenario = first['_facts'], first['_scenario']
            age = 'unknown' if facts.age_months is None else f'{facts.age_months // 12} y {facts.age_months % 12} m'
            allergies = ', '.join(facts.allergies) if facts.allergy_status == 'confirmed' else facts.allergy_status
            current = ', '.join(facts.current_medicines) if facts.medicine_status == 'confirmed' else facts.medicine_status
            yes = ', '.join(c for c, v in facts.conditions.items() if v == 'yes') or 'none'
            heard = 'not recorded' if scenario['findings'] is None else ', '.join(sorted(scenario['findings'])) or 'none'
            for rank, result in enumerate(order(results), start=1):
                writer.writerow([case, scenario['condition'], age, facts.weight_kg or '', allergies, current, yes, heard,
                                 result['medicine'], result['name'], result['status'], rank, '', ''])


def main(scenarios=3000, doctor_labels=None, verbose=True):
    data = build(scenarios, SEED)
    groups = [screen_scenario(s) for s in data]
    review = build(24, REVIEW_SEED)
    review_groups = []
    for scenario in review:
        results = screen_scenario(scenario)
        for result in results:
            result['_facts'], result['_scenario'] = scenario['facts'], scenario
        review_groups.append(results)
    label_source = 'provisional relevance policy (ranking.relevance_policy), pending doctor review'
    if doctor_labels:
        used = apply_doctor_labels(review_groups, doctor_labels)
        groups += review_groups
        label_source = f'relevance policy plus {used} doctor-ranked candidates ({Path(doctor_labels).name})'

    split = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=SEED)
    group_ids = np.arange(len(groups))
    train_idx, test_idx = next(split.split(group_ids, groups=group_ids))
    train, test = [groups[i] for i in train_idx], [groups[i] for i in test_idx]

    def matrix(selection):
        rows = [r for g in selection for r in g]
        return (np.array([r['features'] for r in rows], dtype=float), np.array([r['label'] for r in rows]),
                np.repeat(np.arange(len(selection)), [len(g) for g in selection]))

    x_train, y_train, q_train = matrix(train)
    model = xgboost.XGBRanker(
        objective='rank:pairwise', n_estimators=200, learning_rate=0.1, max_depth=3, subsample=0.9,
        monotone_constraints='(' + ','.join(str(MONOTONE[f]) for f in FEATURES) + ')', random_state=SEED,
    )
    model.fit(x_train, y_train, qid=q_train)
    booster = model.get_booster()
    booster.feature_names = list(FEATURES)

    metrics = {'rules_only': evaluate(test, rules_order), 'ml_ranker': evaluate(test, model_order(booster)),
               'train_consultations': len(train), 'test_consultations': len(test)}
    importance = booster.get_score(importance_type='total_gain')
    total = sum(importance.values()) or 1
    booster.save_model(str(MODEL_PATH))
    META_PATH.write_text(json.dumps({
        'version': VERSION, 'model': 'XGBoost learning-to-rank (rank:pairwise), monotone constraints',
        'features': list(FEATURES), 'monotone': MONOTONE, 'label_source': label_source,
        'scenarios': len(groups), 'formulary': formulary_version()['version'],
        'trained_at': datetime.date.today().isoformat(), 'metrics': metrics,
        'feature_importance': {k: round(v / total, 3) for k, v in sorted(importance.items(), key=lambda i: -i[1])},
        'note': 'Synthetic consultations. Labels are provisional until the doctor review sheet is completed.',
    }, indent=2), encoding='utf-8')
    write_review_sheet(review_groups, booster)
    if verbose:
        print(json.dumps(metrics, indent=2))
        print('Feature importance:', {k: round(v / total, 3) for k, v in sorted(importance.items(), key=lambda i: -i[1])})
        print('Saved', MODEL_PATH.name, META_PATH.name, REVIEW_SHEET.name)
    return metrics
