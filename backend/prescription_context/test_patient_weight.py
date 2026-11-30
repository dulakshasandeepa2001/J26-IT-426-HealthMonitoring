"""Weight recorded in Step 2 (required under 18). Only the test database is used."""

from datetime import date

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from .models import (
    PrescriptionContextConsultation as Consultation,
    PrescriptionContextPatientcontext as PatientContext,
)


class PatientWeightTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.doctor = User.objects.create_user(username='weight-doctor', role='doctor', is_approved=True)
        today = date.today()
        cls.child = User.objects.create_user(username='weight-child', role='patient', is_approved=True,
                                             birthday=date(today.year - 8, 1, 1))
        cls.adult = User.objects.create_user(username='weight-adult', role='patient', is_approved=True,
                                             birthday=date(today.year - 30, 1, 1))
        cls.no_dob = User.objects.create_user(username='weight-no-dob', role='patient', is_approved=True)
        cls.child_visit = Consultation.objects.create(doctor=cls.doctor, patient=cls.child, reason='Child visit')
        cls.adult_visit = Consultation.objects.create(doctor=cls.doctor, patient=cls.adult, reason='Adult visit')
        cls.no_dob_visit = Consultation.objects.create(doctor=cls.doctor, patient=cls.no_dob, reason='No DOB visit')

    def setUp(self):
        self.client = APIClient()
        self.client.force_login(self.doctor)

    def save(self, visit, **extra):
        body = {'allergy_status': 'none', 'allergies': [], 'medicine_status': 'none', 'current_medicines': [],
                'reviewed': True, 'expected_updated_at': None, **extra}
        return self.client.post(f'/api/prescription/consultations/{visit.pk}/patient-context/', body, format='json')

    def test_child_requires_weight(self):
        response = self.save(self.child_visit)
        self.assertEqual(response.status_code, 400)
        self.assertIn('weight_kg', response.json())
        self.assertFalse(PatientContext.objects.filter(patient=self.child).exists())

    def test_child_weight_is_saved_with_visit_provenance(self):
        response = self.save(self.child_visit, weight_kg='24.5')
        self.assertEqual(response.status_code, 200, response.content)
        context = PatientContext.objects.get(patient=self.child)
        self.assertEqual(str(context.weight), '24.50')
        self.assertEqual(context.weight_unit, 'kg')
        self.assertEqual(context.provenance['weight_recorded_consultation'], str(self.child_visit.pk))
        self.assertEqual(context.provenance['weight_recorded_by'], self.doctor.pk)

    def test_adult_weight_is_optional_and_kept_when_not_resent(self):
        self.assertEqual(self.save(self.adult_visit).status_code, 200)
        first = self.save(self.adult_visit, weight_kg=70, expected_updated_at=PatientContext.objects.get(patient=self.adult).updated_at.isoformat())
        self.assertEqual(first.status_code, 200, first.content)
        again = self.save(self.adult_visit, expected_updated_at=first.json()['updated_at'])
        self.assertEqual(again.status_code, 200)
        self.assertEqual(str(PatientContext.objects.get(patient=self.adult).weight), '70.00')

    def test_unknown_age_does_not_block_saving(self):
        self.assertEqual(self.save(self.no_dob_visit).status_code, 200)

    def test_weight_said_in_the_consultation_is_proposed(self):
        from .reported_conditions import reported_weight
        cases = {
            'The child weighs 24.5 kg and has fever.': 24.5,
            'weight is 18 kilos': 18.0,
            'දරුවගේ බර කිලෝ 25යි, උණ තියෙනවා': 25.0,
            'බර 30ක් විතර': 30.0,
            '25 කිලෝ තියෙනවා': 25.0,
        }
        for text, kg in cases.items():
            with self.subTest(text=text):
                self.assertEqual(reported_weight({'transcript_summary': text})['kg'], kg)
        for text in ('Fever for 3 days, temperature 38.5', "mother's weight is 60 kg", ''):
            with self.subTest(text=text):
                self.assertIsNone(reported_weight({'transcript_summary': text}))

    def test_pregnancy_is_asked_only_for_adult_female_patients(self):
        from .patient_data import pregnancy_applicable
        today = date.today()
        woman = User(gender='female', birthday=date(today.year - 30, 1, 1))
        girl = User(gender='female', birthday=date(today.year - 12, 1, 1))
        man = User(gender='male', birthday=date(today.year - 30, 1, 1))
        unrecorded = User(birthday=date(today.year - 30, 1, 1))
        self.assertTrue(pregnancy_applicable(woman))
        self.assertFalse(pregnancy_applicable(girl))
        self.assertFalse(pregnancy_applicable(man))
        self.assertTrue(pregnancy_applicable(unrecorded), 'gender not recorded yet: still asked')

    def test_pregnancy_is_saved_as_no_when_not_applicable(self):
        response = self.save(self.child_visit, weight_kg='24.5', conditions={
            'asthma_copd': 'unknown', 'pregnancy': 'yes', 'kidney_disease': 'unknown', 'liver_disease': 'unknown'})
        self.assertEqual(response.status_code, 200, response.content)
        saved = PatientContext.objects.get(patient=self.child).provenance['clinical_conditions']['values']
        self.assertEqual(saved['pregnancy'], 'no')

    def test_implausible_weight_is_rejected(self):
        for value in ('0', '0.1', '301', 'abc'):
            with self.subTest(value=value):
                self.assertEqual(self.save(self.child_visit, weight_kg=value).status_code, 400)
