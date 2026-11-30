"""Live-queue handoff from the doctor dashboard. Only the test database is used."""

import datetime

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Appointment, User
from .models import (
    PrescriptionContextConsultation as Consultation,
    PrescriptionContextConsultationanalysis as Analysis,
)

ENDPOINT = '/api/prescription/consultations/from-appointment/'

# Shape returned by /api/consultation/analyze-voice/ (the dashboard keeps `payload`).
VOICE_ANALYSIS = {
    'transcript_summary': 'Patient has high fever and cough for two days.',
    'patient_location': {'district': 'Matara'},
    'clinical_vitals': {'temperature': '38.9 C', 'spo2': 97, 'heart_rate': ''},
    'extracted_clinical_notes': {
        'chief_complaint': 'High fever and cough',
        'patient_reported_allergies': ['Penicillin'],
        'patient_current_medications': [],
        'allergy_status': 'reported',
    },
    'extracted_symptoms': [
        {'symptom_code': 'high_fever', 'symptom_label': 'High Fever', 'duration': '2 days', 'severity': 'moderate', 'severity_weight': 4, 'confidence': 0.9},
        {'symptom_code': 'fever', 'symptom_label': 'Fever', 'duration': '2 days', 'severity': 'mild', 'severity_weight': 2, 'confidence': 0.7},
        {'symptom_code': 'cough', 'symptom_label': 'Cough', 'duration': '2 days', 'severity': 'mild', 'severity_weight': 2, 'confidence': 1.4},
    ],
    'primary_diagnosis': {'condition_code': 'INFLUENZA', 'condition_label': 'Influenza', 'confidence': 0.82, 'severity_level': 'Moderate', 'icd_10_code': 'J11'},
    'differential_diagnoses': [{'condition_code': 'COMMON_COLD', 'condition_label': 'Common Cold', 'confidence': 0.1}],
    'recommended_precautions': ['Rest'],
    'suggested_treatment_categories': ['Antipyretic'],
}


class LiveQueueHandoffTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.doctor = User.objects.create_user(username='queue-doctor', role='doctor', is_approved=True, doctorID='DOC-0901')
        cls.other_doctor = User.objects.create_user(username='queue-other', role='doctor', is_approved=True, doctorID='DOC-0902')
        cls.patient = User.objects.create_user(username='queue-patient', role='patient', is_approved=True)
        cls.appointment = cls.book(cls.patient, 'DOC-0901', 1)

    @classmethod
    def book(cls, patient, doctor_code, token, status='booked'):
        return Appointment.objects.create(
            patient=patient, doctor_id=doctor_code, doctor_name='Dr. Test',
            appointment_date=datetime.date.today(), token_number=token, token_label=f'#{token:02d}', status=status,
        )

    def setUp(self):
        self.client = APIClient()
        self.client.force_login(self.doctor)

    def open(self, **data):
        return self.client.post(ENDPOINT, {'appointment_id': self.appointment.pk, **data}, format='json')

    def test_creates_visit_for_booked_patient_and_saves_analysis(self):
        response = self.open(analysis=VOICE_ANALYSIS, language='si')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['analysis_status'], 'saved')
        visit = Consultation.objects.get(pk=response.data['consultation']['id'])
        self.assertEqual((visit.doctor, visit.patient, visit.is_demo), (self.doctor, self.patient, False))
        payload = Analysis.objects.get(consultation=visit).payload
        self.assertEqual(payload['condition_candidates'], [{'code': 'influenza', 'confidence': 0.82}])
        self.assertEqual(payload['severity']['level'], 'moderate')
        raw = payload['member1']['raw_output']['payload']
        self.assertEqual(raw['extracted_clinical_notes']['patient_reported_allergies'], ['Penicillin'])
        self.assertEqual(raw['extracted_clinical_notes']['vital_signs_mentioned'], {'temperature': '38.9 C', 'oxygen_saturation': '97'})
        # "High Fever" and "Fever" share one identity, so only the first is kept.
        self.assertEqual([item['symptom'] for item in raw['extracted_symptoms']], ['High Fever', 'Cough'])
        # The patient now appears in the doctor's workspace patient list.
        patients = self.client.get('/api/prescription/patients/').data
        self.assertEqual([item['id'] for item in patients], [self.patient.pk])

    def test_doctor_selected_condition_becomes_primary(self):
        selected = {'condition_code': 'CHICKENPOX', 'condition_label': 'Chickenpox (Varicella)', 'confidence': 0.4}
        response = self.open(analysis=VOICE_ANALYSIS, selected_condition=selected)
        payload = Analysis.objects.get(consultation_id=response.data['consultation']['id']).payload
        self.assertEqual(payload['condition_candidates'], [{'code': 'chickenpox', 'confidence': 0.4}])

    def test_repeat_click_reuses_the_same_visit(self):
        first = self.open(analysis=VOICE_ANALYSIS)
        second = self.open(analysis=VOICE_ANALYSIS)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.data['consultation']['id'], first.data['consultation']['id'])
        self.assertEqual(second.data['analysis_status'], 'already_saved')
        self.assertEqual(Consultation.objects.filter(patient=self.patient).count(), 1)

    def test_start_new_opens_a_fresh_visit_with_the_new_analysis(self):
        first = self.open(analysis=VOICE_ANALYSIS)
        second = self.open(analysis=VOICE_ANALYSIS, start_new=True)
        self.assertEqual(second.status_code, 201)
        self.assertNotEqual(second.data['consultation']['id'], first.data['consultation']['id'])
        self.assertEqual(second.data['analysis_status'], 'saved')
        # Without start_new the latest visit is reused.
        third = self.open()
        self.assertEqual(third.data['consultation']['id'], second.data['consultation']['id'])

    def test_other_doctors_appointment_is_rejected(self):
        self.client.force_login(self.other_doctor)
        self.assertEqual(self.open(analysis=VOICE_ANALYSIS).status_code, 404)
        self.assertFalse(Consultation.objects.exists())

    def test_unknown_or_cancelled_appointment_is_rejected(self):
        response = self.client.post(ENDPOINT, {'appointment_id': 999999}, format='json')
        self.assertEqual(response.status_code, 404)
        cancelled = self.book(self.patient, 'DOC-0901', 2, status='cancelled')
        response = self.client.post(ENDPOINT, {'appointment_id': cancelled.pk}, format='json')
        self.assertEqual(response.status_code, 409)

    def test_patient_cannot_use_endpoint(self):
        self.client.force_login(self.patient)
        self.assertEqual(self.open().status_code, 403)

    def test_unusable_analysis_still_opens_visit(self):
        response = self.open(analysis={'primary_diagnosis': {'condition_code': '???'}})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['analysis_status'], 'unusable')
        self.assertFalse(Analysis.objects.exists())
