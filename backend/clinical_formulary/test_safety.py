"""Phase 4 safety-engine scenarios and the screening API. Only the test database is used."""

from datetime import date

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from accounts.models import User
from prescription_context.models import (
    PrescriptionContextConsultation as Consultation,
    PrescriptionContextDiagnosisconfirmation as Diagnosis,
    PrescriptionContextPatientcontext as PatientContext,
)
from prescription_context.reported_conditions import CONDITIONS as PATIENT_CONDITIONS
from .formulary import PATIENT_CONDITIONS as FORMULARY_PATIENT_CONDITIONS, load_formulary
from .safety import PatientFacts, compute_dose, identify_medicine, screen_condition, screen_medicine

ADULT = 360          # 30 years, in months
CHILD = 96           # 8 years


def facts(**overrides):
    base = dict(age_months=ADULT, weight_kg=70, allergy_status='none', medicine_status='none',
                conditions={code: 'no' for code in PATIENT_CONDITIONS})
    base.update(overrides)
    return PatientFacts(**base)


def by_name(results):
    return {r['medicine']: r for r in results}


def severities(result, check):
    return [f['severity'] for f in result['findings'] if f['check'] == check]


class IdentifyTests(SimpleTestCase):
    def test_ids_names_brands_and_strengths(self):
        self.assertEqual(identify_medicine('paracetamol'), 'paracetamol')
        self.assertEqual(identify_medicine('Panadol 500mg'), 'paracetamol')
        self.assertEqual(identify_medicine('TAMIFLU 75 mg'), 'oseltamivir')
        self.assertEqual(identify_medicine('Brufen syrup'), 'ibuprofen')
        self.assertEqual(identify_medicine('Jeevanee ORS'), 'ors')
        self.assertEqual(identify_medicine('zinc sulphate 20 mg'), 'zinc')

    def test_unknown_and_empty(self):
        self.assertIsNone(identify_medicine('Amoxicillin 250 mg'))
        self.assertIsNone(identify_medicine(''))
        self.assertIsNone(identify_medicine(None))

    def test_condition_lists_stay_in_sync(self):
        self.assertEqual(set(PATIENT_CONDITIONS), FORMULARY_PATIENT_CONDITIONS)


class AllergyTests(SimpleTestCase):
    def test_brand_allergy_blocks_whole_group(self):
        result = screen_medicine('ibuprofen', facts(allergy_status='confirmed', allergies=('Brufen - rash',)))
        self.assertEqual(result['status'], 'blocked')
        self.assertEqual(result['checks']['allergy'], 'block')

    def test_aspirin_allergy_cross_reacts_with_ibuprofen(self):
        result = screen_medicine('ibuprofen', facts(allergy_status='confirmed', allergies=('Aspirin',)))
        self.assertEqual(result['checks']['allergy'], 'block')

    def test_unrelated_allergy_is_ok(self):
        result = screen_medicine('paracetamol', facts(allergy_status='confirmed', allergies=('Penicillin', 'Pollen')))
        self.assertEqual(result['checks']['allergy'], 'ok')

    def test_unknown_allergy_status_warns(self):
        result = screen_medicine('paracetamol', facts(allergy_status='unknown'))
        self.assertEqual(result['checks']['allergy'], 'warning')
        self.assertEqual(result['status'], 'caution')

    def test_neuraminidase_allergy_blocks_both_antivirals(self):
        flu = by_name(screen_condition('influenza', facts(allergy_status='confirmed', allergies=('Tamiflu',))))
        self.assertEqual(flu['oseltamivir']['status'], 'blocked')
        self.assertEqual(flu['zanamivir']['status'], 'blocked')
        self.assertNotEqual(flu['baloxavir']['checks']['allergy'], 'block')

    def test_free_text_medicine_matches_allergy_group(self):
        result = screen_medicine('Diclofenac 50 mg', facts(allergy_status='confirmed', allergies=('NSAIDs',)))
        self.assertEqual(result['status'], 'blocked')
        self.assertIsNone(result['medicine'])


class DoseTests(SimpleTestCase):
    def test_child_paracetamol_dose_by_weight(self):
        dose = screen_medicine('paracetamol', facts(age_months=CHILD, weight_kg=24.5))['dose']
        self.assertEqual(dose['single_dose'], 367.5)
        self.assertEqual(dose['max_daily'], 1470)

    def test_per_kg_dose_is_capped(self):
        result = screen_medicine('paracetamol', facts(age_months=140, weight_kg=90))
        self.assertEqual(result['dose']['single_dose'], 1000)
        self.assertTrue(result['dose']['capped'])

    def test_adult_fixed_dose_needs_no_weight(self):
        result = screen_medicine('paracetamol', facts(weight_kg=None))
        self.assertEqual(result['dose']['single_dose'], 1000)
        self.assertEqual(result['dose']['single_dose_min'], 500)
        self.assertFalse(result['needs_weight'])

    def test_oseltamivir_weight_band(self):
        self.assertEqual(screen_medicine('oseltamivir', facts(age_months=CHILD, weight_kg=24.5))['dose']['single_dose'], 60)

    def test_child_without_weight_needs_weight(self):
        result = screen_medicine('oseltamivir', facts(age_months=CHILD, weight_kg=None))
        self.assertTrue(result['needs_weight'])
        self.assertIsNone(result['dose'])
        self.assertEqual(result['status'], 'caution')

    def test_adult_baloxavir_asks_for_weight_on_demand(self):
        result = screen_medicine('baloxavir', facts(weight_kg=None))
        self.assertTrue(result['needs_weight'])
        self.assertEqual(screen_medicine('baloxavir', facts(weight_kg=85))['dose']['single_dose'], 80)

    def test_below_minimum_age_blocks(self):
        self.assertEqual(screen_medicine('loperamide', facts(age_months=CHILD, weight_kg=25))['checks']['dose'], 'block')
        self.assertEqual(screen_medicine('zanamivir', facts(age_months=60, weight_kg=18))['status'], 'blocked')

    def test_above_maximum_age_blocks_zinc(self):
        self.assertEqual(screen_medicine('zinc', facts())['checks']['dose'], 'block')

    def test_ondansetron_under_8kg_has_no_dose(self):
        result = screen_medicine('ondansetron', facts(age_months=8, weight_kg=7.5))
        self.assertEqual(result['checks']['dose'], 'warning')
        self.assertIsNone(result['dose'])

    def test_unknown_age_warns(self):
        result = screen_medicine('paracetamol', facts(age_months=None))
        self.assertEqual(result['checks']['dose'], 'warning')
        self.assertIsNone(result['dose'])

    def test_instruction_dose(self):
        self.assertEqual(compute_dose({'dose_type': 'instruction', 'text': 'Apply'}, None), {'type': 'instruction', 'text': 'Apply'})


class DiseaseExclusionTests(SimpleTestCase):
    def test_nsaid_blocked_in_chickenpox(self):
        result = screen_medicine('ibuprofen', facts(), condition_code='chickenpox')
        self.assertEqual(result['checks']['disease'], 'block')

    def test_aspirin_blocked_under_16_in_influenza(self):
        result = screen_medicine('aspirin', facts(age_months=120, weight_kg=30), condition_code='influenza')
        self.assertEqual(result['checks']['disease'], 'block')

    def test_aspirin_not_age_blocked_for_adult_influenza(self):
        result = screen_medicine('aspirin', facts(), condition_code='influenza')
        self.assertNotEqual(result['checks']['disease'], 'block')

    def test_nsaid_warning_in_gastroenteritis(self):
        result = screen_medicine('ibuprofen', facts(), condition_code='viral_gastroenteritis')
        self.assertEqual(result['checks']['disease'], 'warning')

    def test_manual_medicine_outside_candidates_is_flagged(self):
        result = screen_medicine('loperamide', facts(), condition_code='influenza')
        self.assertTrue(any('Not a listed candidate' in f['message'] for f in result['findings']))


class PatientConditionTests(SimpleTestCase):
    def test_asthma_blocks_zanamivir_and_warns_ibuprofen(self):
        asthma = facts(conditions={**facts().conditions, 'asthma_copd': 'yes'})
        self.assertEqual(screen_medicine('zanamivir', asthma)['checks']['conditions'], 'block')
        self.assertEqual(screen_medicine('ibuprofen', asthma)['checks']['conditions'], 'warning')

    def test_kidney_disease_blocks_ibuprofen_and_warns_antivirals(self):
        kidney = facts(conditions={**facts().conditions, 'kidney_disease': 'yes'})
        self.assertEqual(screen_medicine('ibuprofen', kidney)['status'], 'blocked')
        self.assertEqual(screen_medicine('oseltamivir', kidney)['checks']['conditions'], 'warning')
        self.assertEqual(screen_medicine('acyclovir', kidney)['checks']['conditions'], 'warning')

    def test_liver_disease_warns_paracetamol(self):
        liver = facts(conditions={**facts().conditions, 'liver_disease': 'yes'})
        result = screen_medicine('paracetamol', liver)
        self.assertEqual(result['checks']['conditions'], 'warning')
        self.assertEqual(result['status'], 'caution')

    def test_pregnancy_blocks_vitamin_a_ibuprofen_baloxavir(self):
        pregnant = facts(conditions={**facts().conditions, 'pregnancy': 'yes'})
        for med in ('vitamin_a', 'ibuprofen', 'baloxavir'):
            self.assertEqual(screen_medicine(med, pregnant)['status'], 'blocked', med)
        self.assertEqual(screen_medicine('paracetamol', pregnant)['status'], 'ok')

    def test_unknown_status_turns_block_rule_into_warning(self):
        unknown = facts(conditions={})
        result = screen_medicine('zanamivir', unknown)
        self.assertEqual(result['checks']['conditions'], 'warning')
        self.assertEqual(result['status'], 'caution')

    def test_pregnancy_rules_skipped_for_young_children(self):
        child = facts(age_months=CHILD, weight_kg=25, conditions={})
        self.assertFalse(any('Pregnancy' in f['message'] for f in screen_medicine('baloxavir', child)['findings']))


class InteractionAndDuplicateTests(SimpleTestCase):
    def test_warfarin_blocks_ibuprofen_and_warns_paracetamol(self):
        on_warfarin = facts(medicine_status='confirmed', current_medicines=('Warfarin 5 mg daily',))
        self.assertEqual(screen_medicine('ibuprofen', on_warfarin)['checks']['interactions'], 'block')
        self.assertEqual(screen_medicine('paracetamol', on_warfarin)['checks']['interactions'], 'warning')

    def test_maoi_blocks_dextromethorphan(self):
        result = screen_medicine('dextromethorphan', facts(medicine_status='confirmed', current_medicines=('Phenelzine',)))
        self.assertEqual(result['status'], 'blocked')

    def test_reverse_direction_interaction_with_coprescribed_medicine(self):
        # Baloxavir lists zinc; screening zinc with baloxavir on the pad must also warn.
        result = screen_medicine('zinc', facts(age_months=36, weight_kg=14), others=['baloxavir'])
        self.assertEqual(result['checks']['interactions'], 'warning')

    def test_unknown_current_medicines_warns(self):
        self.assertEqual(screen_medicine('paracetamol', facts(medicine_status='unknown'))['checks']['interactions'], 'warning')

    def test_hidden_paracetamol_duplicate(self):
        result = screen_medicine('paracetamol', facts(medicine_status='confirmed', current_medicines=('Panadol 500 mg',)))
        self.assertEqual(result['checks']['duplicates'], 'warning')

    def test_same_group_duplicate_on_prescription(self):
        result = screen_medicine('zanamivir', facts(), others=['oseltamivir'])
        self.assertEqual(result['checks']['duplicates'], 'warning')

    def test_no_duplicate_for_unrelated_medicines(self):
        self.assertEqual(screen_medicine('paracetamol', facts(), others=['oseltamivir'])['checks']['duplicates'], 'ok')


class PadEntryAndOverrideTests(SimpleTestCase):
    def test_child_paracetamol_pad_wording(self):
        entry = screen_medicine('paracetamol', facts(age_months=CHILD, weight_kg=24.5))['pad_entry']
        self.assertEqual(entry['dosage'], '367.5 mg')
        self.assertEqual(entry['frequency'], 'Four times daily (every 6 hours)')
        self.assertEqual(entry['duration'], 'When needed')
        self.assertIn('Maximum 1,470 mg in 24 hours', entry['instructions'])
        self.assertIn('15 mg/kg x 24.5 kg', entry['instructions'])

    def test_adult_dose_range_and_instruction_type(self):
        self.assertEqual(screen_medicine('paracetamol', facts())['pad_entry']['dosage'], '500 mg - 1,000 mg')
        self.assertEqual(screen_medicine('calamine_lotion', facts())['pad_entry']['dosage'], 'As directed')

    def test_no_pad_entry_without_dose(self):
        self.assertIsNone(screen_medicine('oseltamivir', facts(age_months=CHILD, weight_kg=None))['pad_entry'])
        self.assertIsNone(screen_medicine('Amoxicillin', facts())['pad_entry'])

    def test_allergy_block_cannot_be_overridden(self):
        result = screen_medicine('ibuprofen', facts(allergy_status='confirmed', allergies=('Brufen',)))
        self.assertEqual(result['status'], 'blocked')
        self.assertFalse(result['overridable'])

    def test_other_blocks_can_be_overridden_with_reason(self):
        kidney = facts(conditions={**facts().conditions, 'kidney_disease': 'yes'})
        self.assertTrue(screen_medicine('ibuprofen', kidney)['overridable'])
        self.assertFalse(screen_medicine('paracetamol', kidney)['overridable'])  # not blocked


class RankingTests(SimpleTestCase):
    def test_blocked_medicines_rank_last_and_ranks_are_sequential(self):
        asthma = facts(age_months=CHILD, weight_kg=24.5, conditions={'asthma_copd': 'yes'})
        results = screen_condition('influenza', asthma)
        self.assertEqual([r['rank'] for r in results], list(range(1, len(results) + 1)))
        self.assertEqual(results[-1]['medicine'], 'zanamivir')
        self.assertEqual([r['medicine'] for r in results[:2]], ['oseltamivir', 'paracetamol'])

    def test_every_condition_screens_without_errors(self):
        for code in load_formulary()['conditions']:
            for patient in (facts(), facts(age_months=CHILD, weight_kg=25), facts(age_months=None, allergy_status='unknown')):
                results = screen_condition(code, patient)
                self.assertTrue(results, code)
                for result in results:
                    self.assertIn(result['status'], ('ok', 'caution', 'blocked'))
                    self.assertTrue(all(result['checks'][c] != 'not_applicable' for c in ('allergy', 'dose', 'interactions')))


class ScreeningApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        today = date.today()
        cls.doctor = User.objects.create_user(username='screen-doctor', role='doctor', is_approved=True)
        cls.other_doctor = User.objects.create_user(username='screen-other', role='doctor', is_approved=True)
        cls.patient = User.objects.create_user(username='screen-child', role='patient', is_approved=True,
                                               birthday=date(today.year - 8, 1, 1))
        cls.visit = Consultation.objects.create(doctor=cls.doctor, patient=cls.patient, reason='Flu')

    def setUp(self):
        self.client = APIClient()
        self.client.force_login(self.doctor)
        self.url = f'/api/prescription/consultations/{self.visit.pk}/medicine-screening/'

    def review(self, conditions=None, allergies=()):
        PatientContext.objects.update_or_create(patient=self.patient, defaults=dict(
            updated_by=self.doctor, weight=24.5, weight_unit='kg',
            allergy_status='confirmed' if allergies else 'none', allergies=list(allergies),
            medicine_status='none', current_medicines=[],
            provenance={'last_reviewed_consultation': str(self.visit.pk), 'weight_recorded_consultation': str(self.visit.pk),
                        'clinical_conditions': {'values': conditions or {}, 'consultation_id': str(self.visit.pk)}}))

    def confirm(self, code='influenza', label='Influenza'):
        Diagnosis.objects.create(consultation=self.visit, doctor=self.doctor, condition_code=code, condition_label=label)

    def test_requires_step_2(self):
        self.confirm()
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data['code'], 'patient_information_not_reviewed')

    def test_requires_confirmed_diagnosis_for_ranking(self):
        self.review()
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data['code'], 'diagnosis_not_confirmed')

    def test_ranks_candidates_with_saved_facts(self):
        self.review(conditions={'asthma_copd': 'yes'})
        self.confirm()
        response = self.client.post(self.url, {}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body['diagnosis']['code'], 'influenza')
        self.assertEqual(body['patient']['weight_source'], 'this_visit')
        self.assertEqual(body['patient']['age_months'], 8 * 12 + date.today().month - 1 - (date.today().day < 1))
        self.assertEqual(body['results'][0]['medicine'], 'oseltamivir')
        self.assertEqual(body['results'][-1]['status'], 'blocked')
        self.assertEqual(body['formulary']['status'], 'pending_advisor_review')
        self.assertIn('advice', body['guidance'])

    def test_screens_manual_medicines_with_pad_context(self):
        self.review(allergies=('Brufen',))
        self.confirm()
        response = self.client.post(self.url, {'medicines': ['Nurofen 100 mg/5 ml', 'paracetamol'],
                                               'selected': ['paracetamol']}, format='json')
        results = response.json()['results']
        self.assertEqual(results[0]['status'], 'blocked')
        self.assertEqual(results[1]['candidate']['priority'], 1)
        self.assertEqual(results[1]['checks']['duplicates'], 'ok')  # itself is not a duplicate

    def test_typed_diagnosis_uses_the_label(self):
        self.review()
        self.confirm(code='MANUAL', label='Chicken pox')
        body = self.client.post(self.url, {}, format='json').json()
        self.assertEqual(body['diagnosis']['code'], 'chickenpox')
        self.assertTrue(body['results'])

    def test_unsupported_diagnosis(self):
        self.review()
        self.confirm(code='dengue', label='Dengue')
        body = self.client.post(self.url, {}, format='json').json()
        self.assertEqual(body['status'], 'unsupported')
        self.assertEqual(body['results'], [])

    def test_weight_override_for_screening_only(self):
        self.review()
        self.confirm()
        body = self.client.post(self.url, {'weight_kg': 30}, format='json').json()
        self.assertEqual(body['patient']['weight_source'], 'entered_for_screening')
        self.assertEqual(PatientContext.objects.get(patient=self.patient).weight, 24.5)

    def test_other_doctor_and_anonymous_denied(self):
        other = APIClient()
        other.force_login(self.other_doctor)
        self.assertEqual(other.post(self.url, {}, format='json').status_code, 404)
        self.assertEqual(APIClient().post(self.url, {}, format='json').status_code, 403)
