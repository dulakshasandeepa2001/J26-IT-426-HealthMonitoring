"""Formulary integrity and helper tests. Only the in-memory test database is used."""

import copy

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from accounts.models import User
from .formulary import (
    CONDITIONS, FormularyError, allergy_groups_for, condition_candidates, load_formulary,
    match_dose_rule, validate,
)

SAMPLE_AGES = [0, 2, 3, 5, 6, 11, 12, 23, 24, 59, 60, 71, 72, 83, 84, 120, 143, 144, 155, 156, 191, 192, 215, 216, 480, 900]
SAMPLE_WEIGHTS = [None, 3, 7.9, 8, 10, 15, 15.1, 19.9, 20, 23, 23.1, 30, 30.1, 40, 40.1, 79.9, 80, 120]


class FormularyDataTests(SimpleTestCase):
    def test_shipped_formulary_is_valid(self):
        data = load_formulary()
        self.assertEqual(validate(data), [])
        self.assertEqual(set(data['conditions']), set(CONDITIONS))
        self.assertEqual(data['status'], 'pending_advisor_review')

    def test_every_age_and_weight_matches_at_most_one_rule(self):
        # match_dose_rule raises on overlapping rules; a gap is only allowed
        # where documented (ondansetron below 8 kg).
        for med_id, med in load_formulary()['medicines'].items():
            if med.get('reference_only'):
                continue
            for age in SAMPLE_AGES:
                for weight in SAMPLE_WEIGHTS:
                    status, rule = match_dose_rule(med, age, weight)
                    if status == 'no_rule':
                        self.assertEqual((med_id, weight is not None and weight < 8), ('ondansetron', True),
                                         f'{med_id}: no dose rule at {age} months / {weight} kg')
                    if status == 'matched':
                        self.assertIsNotNone(rule)

    def test_weight_bands_follow_label_boundaries(self):
        meds = load_formulary()['medicines']
        oseltamivir = meds['oseltamivir']
        self.assertEqual(match_dose_rule(oseltamivir, 60, 15)[1]['amount'], 30)
        self.assertEqual(match_dose_rule(oseltamivir, 60, 15.1)[1]['amount'], 45)
        self.assertEqual(match_dose_rule(oseltamivir, 60, 40)[1]['amount'], 60)
        self.assertEqual(match_dose_rule(oseltamivir, 60, 40.1)[1]['amount'], 75)
        self.assertEqual(match_dose_rule(oseltamivir, 160, None)[1]['amount'], 75)
        self.assertEqual(match_dose_rule(oseltamivir, 60, None), ('needs_weight', None))
        self.assertEqual(match_dose_rule(meds['baloxavir'], 120, 20)[1]['amount'], 40)
        self.assertEqual(match_dose_rule(meds['baloxavir'], 120, 19.9)[1]['dose_type'], 'per_kg')
        self.assertEqual(match_dose_rule(meds['baloxavir'], 120, 80)[1]['amount'], 80)
        self.assertEqual(match_dose_rule(meds['ondansetron'], 24, 8)[1]['amount'], 2)
        self.assertEqual(match_dose_rule(meds['ondansetron'], 24, 7.9), ('no_rule', None))

    def test_age_scope_and_vitamin_a_age_doses(self):
        meds = load_formulary()['medicines']
        self.assertEqual(match_dose_rule(meds['acyclovir'], 12, 10), ('below_minimum', None))
        self.assertEqual(match_dose_rule(meds['zinc'], 72, 20), ('above_maximum', None))
        self.assertEqual(match_dose_rule(meds['paracetamol'], None, 20), ('age_unknown', None))
        self.assertEqual(match_dose_rule(meds['vitamin_a'], 3)[1]['amount'], 50000)
        self.assertEqual(match_dose_rule(meds['vitamin_a'], 8)[1]['amount'], 100000)
        self.assertEqual(match_dose_rule(meds['vitamin_a'], 30)[1]['amount'], 200000)

    def test_allergy_terms_map_to_groups(self):
        self.assertEqual(allergy_groups_for('Brufen (rash)'), ['nsaid_salicylate'])
        self.assertEqual(allergy_groups_for('Panadol'), ['paracetamol'])
        self.assertEqual(allergy_groups_for('allergic to TAMIFLU'), ['neuraminidase_inhibitor'])
        self.assertEqual(allergy_groups_for('Penicillin - hives'), ['penicillin'])
        self.assertEqual(allergy_groups_for('pollen'), [])
        # Whole-word matching: "aspirinate" is not "aspirin".
        self.assertEqual(allergy_groups_for('aspirinate'), [])

    def test_condition_candidates_and_exclusions(self):
        flu = [item['medicine'] for item in condition_candidates('influenza')]
        self.assertEqual(flu[:2], ['oseltamivir', 'paracetamol'])
        self.assertNotIn('cetirizine', flu)
        self.assertIsNone(condition_candidates('common_cold'))
        chickenpox = load_formulary()['conditions']['chickenpox']
        self.assertIn({'class': 'nsaid', 'severity': 'block', 'reason': chickenpox['exclusions'][2]['reason']}, chickenpox['exclusions'])

    def test_validation_catches_broken_data(self):
        data = copy.deepcopy(load_formulary())
        data['conditions']['influenza']['candidates'].append({'medicine': 'missing_med', 'priority': 1})
        data['medicines']['paracetamol']['dose_rules'][0]['max_single_dose'] = None
        data['medicines']['ibuprofen']['allergy_groups'].append('unknown_group')
        problems = validate(data)
        self.assertTrue(any('unknown medicine missing_med' in p for p in problems))
        self.assertTrue(any('max_single_dose is required' in p for p in problems))
        self.assertTrue(any('unknown allergy group unknown_group' in p for p in problems))

    def test_overlapping_rules_raise(self):
        med = copy.deepcopy(load_formulary()['medicines']['paracetamol'])
        med['dose_rules'].append(dict(med['dose_rules'][1]))
        with self.assertRaises(FormularyError):
            match_dose_rule(med, 200)


class FormularyApiTests(TestCase):
    url = '/api/prescription/formulary/'

    def test_doctor_can_read_formulary(self):
        doctor = User.objects.create_user(username='formulary-doctor', role='doctor', is_approved=True)
        client = APIClient()
        client.force_login(doctor)
        response = client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data['conditions']), set(CONDITIONS))
        self.assertEqual(len(response.data['content_hash']), 64)

    def test_non_doctors_are_denied(self):
        self.assertEqual(APIClient().get(self.url).status_code, 403)
        patient = User.objects.create_user(username='formulary-patient', role='patient', is_approved=True)
        client = APIClient()
        client.force_login(patient)
        self.assertEqual(client.get(self.url).status_code, 403)
