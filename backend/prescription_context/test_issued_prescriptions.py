"""Approved prescriptions sent to the patient portal. Only the test database is used."""

from datetime import date

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from .models import (
    IssuedPrescription,
    PrescriptionContextConsultation as Consultation,
    PrescriptionContextDiagnosisconfirmation as Diagnosis,
)

MEDICINES = [{'name': 'Paracetamol', 'dosage': '500 mg tablet', 'frequency': 'every 6 hours', 'duration': '3 days',
              'instructions': 'After food'}]


class IssuedPrescriptionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.doctor = User.objects.create_user(username='issue-doctor', role='doctor', is_approved=True,
                                              degrees='MBBS', working_hospital='Test Hospital')
        cls.other_doctor = User.objects.create_user(username='issue-other', role='doctor', is_approved=True)
        cls.patient = User.objects.create_user(username='issue-patient', role='patient', is_approved=True,
                                               gender='female', birthday=date(1990, 1, 1))
        cls.other_patient = User.objects.create_user(username='issue-other-patient', role='patient', is_approved=True)
        cls.visit = Consultation.objects.create(doctor=cls.doctor, patient=cls.patient, reason='Visit')
        Diagnosis.objects.create(consultation=cls.visit, doctor=cls.doctor, condition_code='influenza', condition_label='Influenza')

    def client_for(self, user):
        client = APIClient()
        client.force_login(user)
        return client

    def issue(self, client=None, **body):
        client = client or self.client_for(self.doctor)
        return client.post(f'/api/prescription/consultations/{self.visit.pk}/issue/',
                           {'medicines': MEDICINES, 'advice': 'Rest', **body}, format='json')

    def test_doctor_issues_and_patient_sees_it(self):
        response = self.issue()
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()['diagnosis'], 'Influenza')
        mine = self.client_for(self.patient).get('/api/prescription/my-prescriptions/').json()
        self.assertEqual(len(mine), 1)
        self.assertEqual(mine[0]['medicines'][0]['name'], 'Paracetamol')
        self.assertEqual(mine[0]['doctor']['hospital'], 'Test Hospital')

    def test_re_approving_replaces_the_same_prescription(self):
        self.issue()
        self.issue(medicines=[{**MEDICINES[0], 'name': 'Oseltamivir'}])
        self.assertEqual(IssuedPrescription.objects.count(), 1)
        self.assertEqual(IssuedPrescription.objects.get().medicines[0]['name'], 'Oseltamivir')

    def test_withdrawn_prescription_is_hidden_from_the_patient(self):
        self.issue()
        response = self.client_for(self.doctor).delete(f'/api/prescription/consultations/{self.visit.pk}/issue/')
        self.assertEqual(response.status_code, 204)
        self.assertEqual(self.client_for(self.patient).get('/api/prescription/my-prescriptions/').json(), [])

    def test_other_patients_and_doctors_cannot_access(self):
        self.issue()
        self.assertEqual(self.client_for(self.other_patient).get('/api/prescription/my-prescriptions/').json(), [])
        self.assertEqual(self.issue(client=self.client_for(self.other_doctor)).status_code, 404)
        self.assertEqual(self.client_for(self.doctor).get('/api/prescription/my-prescriptions/').status_code, 403)
        self.assertEqual(self.issue(client=self.client_for(self.patient)).status_code, 403)

    def test_needs_a_confirmed_diagnosis_and_a_medicine(self):
        bare = Consultation.objects.create(doctor=self.doctor, patient=self.patient, reason='No diagnosis')
        client = self.client_for(self.doctor)
        response = client.post(f'/api/prescription/consultations/{bare.pk}/issue/', {'medicines': MEDICINES}, format='json')
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.issue(medicines=[]).status_code, 400)
        self.assertEqual(self.issue(medicines=[{'name': '  '}]).status_code, 400)

    def test_doctor_sees_issued_history_only_for_their_patients(self):
        self.issue()
        mine = self.client_for(self.doctor).get('/api/prescription/issued-prescriptions/').json()
        self.assertEqual([item['patient_id'] for item in mine], [self.patient.pk])
        filtered = self.client_for(self.doctor).get(f'/api/prescription/issued-prescriptions/?patient={self.other_patient.pk}').json()
        self.assertEqual(filtered, [])
        # A doctor with no visit for this patient sees nothing.
        self.assertEqual(self.client_for(self.other_doctor).get('/api/prescription/issued-prescriptions/').json(), [])
        self.assertEqual(self.client_for(self.patient).get('/api/prescription/issued-prescriptions/').status_code, 403)

    def test_patient_health_profile_shows_only_their_own_data(self):
        profile = self.client_for(self.patient).get('/api/prescription/my-health-profile/').json()
        self.assertEqual(profile['gender'], 'female')
        self.assertEqual(profile['allergy_status'], 'unknown')
        self.assertEqual(profile['allergies'], [])
        self.assertEqual(self.client_for(self.doctor).get('/api/prescription/my-health-profile/').status_code, 403)
