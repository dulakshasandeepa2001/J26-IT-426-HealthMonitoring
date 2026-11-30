"""ML ranking of screened medicines and its explanation (no database needed)."""

from unittest.mock import patch

from django.test import SimpleTestCase

from .ranking import FEATURES, load_ranker, model_info, relevance_policy
from .safety import PatientFacts, screen_condition

NO_CONDITIONS = {'asthma_copd': 'no', 'pregnancy': 'no', 'kidney_disease': 'no', 'liver_disease': 'no'}


def facts(**kw):
    base = dict(age_months=100, weight_kg=24.0, allergy_status='none', medicine_status='none', conditions=NO_CONDITIONS)
    base.update(kw)
    return PatientFacts(**base)


def order(results):
    return [r['medicine'] for r in results]


class RankingModelTests(SimpleTestCase):
    def test_model_is_trained_and_described(self):
        self.assertIsNotNone(load_ranker(), 'clinical_formulary/ml/ranker_model.json is missing')
        info = model_info()
        self.assertIn('pending doctor review', info['label_source'])
        self.assertGreaterEqual(info['metrics']['ml_ranker']['ndcg_at_3'], info['metrics']['rules_only']['ndcg_at_3'])

    def test_every_result_has_an_explanation_that_adds_up(self):
        results = screen_condition('influenza', facts(), findings={'fever', 'cough'})
        self.assertEqual([r['rank'] for r in results], list(range(1, len(results) + 1)))
        for result in results:
            ranking = result['ranking']
            self.assertEqual(ranking['method'], 'ml')
            self.assertTrue(ranking['factors'])
            total = ranking['baseline'] + sum(f['impact'] for f in ranking['factors'])
            self.assertAlmostEqual(total, ranking['score'], delta=0.1)  # SHAP values sum to the score

    def test_treating_the_illness_ranks_first_and_says_why(self):
        results = screen_condition('influenza', facts(), findings={'fever', 'body_aches'})
        self.assertEqual(order(results)[:2], ['oseltamivir', 'paracetamol'])
        top = results[0]['ranking']
        self.assertEqual(top['vs_next']['name'], 'Paracetamol')
        self.assertTrue(any('itself' in reason['text'] for reason in top['vs_next']['reasons']))

    def test_unreported_symptom_lowers_a_symptom_medicine(self):
        with_cough = order(screen_condition('influenza', facts(), findings={'fever', 'cough'}))
        without = screen_condition('influenza', facts(), findings={'fever'})
        self.assertEqual(order(without)[-1], 'dextromethorphan')
        last = without[-1]['ranking']['factors'][0]
        self.assertIn('not reported', last['text'])
        self.assertLess(last['impact'], 0)
        self.assertIn('dextromethorphan', with_cough)

    def test_blocked_first_line_brings_the_alternative_up(self):
        allergic = facts(age_months=360, weight_kg=70, allergy_status='confirmed', allergies=('oseltamivir',))
        results = screen_condition('influenza', allergic, findings={'fever', 'cough'})
        self.assertEqual(results[0]['medicine'], 'baloxavir')
        self.assertTrue(any('alternative' in f['text'] for f in results[0]['ranking']['factors']))
        blocked = [r for r in results if r['status'] == 'blocked']
        self.assertTrue(blocked and all(r['ranking']['gated'] for r in blocked))
        self.assertEqual(results[-len(blocked):], blocked)  # safety gate: blocked always last

    def test_age_group_and_duplicates_are_explained(self):
        child = screen_condition('chickenpox', facts(age_months=72, weight_kg=20), findings={'itching', 'fever'})
        acyclovir = next(r for r in child if r['medicine'] == 'acyclovir')
        self.assertIn('13 years', acyclovir['ranking']['factors'][0]['text'])
        on_paracetamol = facts(age_months=400, weight_kg=65, medicine_status='confirmed', current_medicines=('Panadol 500 mg',))
        gastro = screen_condition('viral_gastroenteritis', on_paracetamol, findings={'diarrhoea', 'fever'})
        self.assertEqual(gastro[0]['medicine'], 'ors')
        paracetamol = next(r for r in gastro if r['medicine'] == 'paracetamol')
        self.assertTrue(any('duplicate' in f['text'] for f in paracetamol['ranking']['factors']))

    def test_without_the_model_guideline_order_is_kept(self):
        with patch('clinical_formulary.ranking.load_ranker', return_value=None):
            results = screen_condition('influenza', facts(), findings={'fever'})
        self.assertTrue(all('ranking' not in r for r in results))
        self.assertEqual(order(results)[:2], ['oseltamivir', 'paracetamol'])

    def test_relevance_policy(self):
        f = dict.fromkeys(FEATURES, 0)
        self.assertEqual(relevance_policy([{**f, 'first_line': 1, 'core_treatment': 1}[k] for k in FEATURES]), 5)
        self.assertEqual(relevance_policy([{**f, 'optional_use': 1, 'symptom_not_heard': 1}[k] for k in FEATURES]), 0)
