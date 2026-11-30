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

    def test_implausible_weight_is_rejected(self):
        for value in ('0', '0.1', '301', 'abc'):
            with self.subTest(value=value):
                self.assertEqual(self.save(self.child_visit, weight_kg=value).status_code, 400)
