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

    def queue_visit(self):
        """A visit opened from the doctor's live queue, as the Consultation Room does it."""
        from accounts.models import Appointment
        self.doctor.doctorID = 'DOC-7001'
        self.doctor.save(update_fields=['doctorID'])
        appointment = Appointment.objects.create(patient=self.patient, doctor_id='DOC-7001', doctor_name='Dr. Test',
                                                 appointment_date=date.today(), token_number=3, token_label='#03', status='serving')
        visit = Consultation.objects.create(doctor=self.doctor, patient=self.patient,
                                            reason=f'Live queue appointment #{appointment.pk} (#03)')
        Diagnosis.objects.create(consultation=visit, doctor=self.doctor, condition_code='influenza', condition_label='Influenza')
        return appointment, visit

    def go_live(self, until='23:59'):
        client = self.client_for(self.doctor)
        client.post('/api/doctor/set-availability/', {'doctor_id': 'DOC-7001', 'doctor_name': 'Dr. Test',
                                                      'is_available': True, 'available_until': until}, format='json')
        return client

    def test_issuing_completes_the_queue_appointment_and_revising_reopens_it(self):
        appointment, visit = self.queue_visit()
        url = f'/api/prescription/consultations/{visit.pk}/issue/'
        client = self.client_for(self.doctor)
        self.assertEqual(client.post(url, {'medicines': MEDICINES}, format='json').status_code, 201)
        appointment.refresh_from_db()
        self.assertEqual(appointment.status, 'completed')
        client.delete(url)
        appointment.refresh_from_db()
        self.assertEqual(appointment.status, 'serving')

    def test_session_list_shows_this_sessions_patients_and_clears_when_it_ends(self):
        from accounts.models import DoctorLiveAvailability
        _, visit = self.queue_visit()
        client = self.go_live()
        client.post(f'/api/prescription/consultations/{visit.pk}/issue/', {'medicines': MEDICINES}, format='json')
        session = client.get('/api/prescription/session-prescriptions/').json()
        self.assertTrue(session['active'])
        self.assertEqual([(row['token'], row['diagnosis']) for row in session['items']], [('#03', 'Influenza')])
        # Going offline ends the session: the list is cleared.
        client.post('/api/doctor/set-availability/', {'doctor_id': 'DOC-7001', 'is_available': False}, format='json')
        self.assertEqual(client.get('/api/prescription/session-prescriptions/').json(), {
            'active': False, 'started_at': None, 'ends_at': None, 'items': []})
        # A new session starts empty; earlier prescriptions are not shown again.
        DoctorLiveAvailability.objects.filter(doctor_id='DOC-7001').update(session_started_at=None)
        self.go_live()
        self.assertEqual(client.get('/api/prescription/session-prescriptions/').json()['items'], [])

    def test_session_started_before_start_times_were_recorded_counts_from_today(self):
        from accounts.models import DoctorLiveAvailability
        _, visit = self.queue_visit()
        client = self.go_live()
        DoctorLiveAvailability.objects.filter(doctor_id='DOC-7001').update(session_started_at=None)
        client.post(f'/api/prescription/consultations/{visit.pk}/issue/', {'medicines': MEDICINES}, format='json')
        session = client.get('/api/prescription/session-prescriptions/').json()
        self.assertTrue(session['active'])
        self.assertEqual(len(session['items']), 1)

    def test_patient_health_profile_shows_only_their_own_data(self):
        profile = self.client_for(self.patient).get('/api/prescription/my-health-profile/').json()
        self.assertEqual(profile['gender'], 'female')
        self.assertEqual(profile['allergy_status'], 'unknown')
        self.assertEqual(profile['allergies'], [])
        self.assertEqual(self.client_for(self.doctor).get('/api/prescription/my-health-profile/').status_code, 403)
