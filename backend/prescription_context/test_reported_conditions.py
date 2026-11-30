"""Safety conditions heard in the voice transcript, and the doctor's confirmation in Step 2."""

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from accounts.models import User
from .models import (
    PrescriptionContextConsultation as Consultation,
    PrescriptionContextConsultationanalysis as Analysis,
    PrescriptionContextContextrevision as Revision,
    PrescriptionContextPatientcontext as PatientContext,
)
from .reported_conditions import detect_conditions, reported_conditions
from .serializers import ConsultationAnalysisSerializer


def values(text):
    return {code: item['value'] for code, item in detect_conditions(text).items()}


class DetectConditionsTests(SimpleTestCase):
    def test_english_positive_mentions(self):
        self.assertEqual(values('I have asthma and use an inhaler. I am 3 months pregnant.'),
                         {'asthma_copd': 'yes', 'pregnancy': 'yes'})
        self.assertEqual(values('He has chronic kidney disease and fatty liver.'),
                         {'kidney_disease': 'yes', 'liver_disease': 'yes'})
        self.assertEqual(values('On dialysis twice a week'), {'kidney_disease': 'yes'})

    def test_english_negation(self):
        self.assertEqual(values('No asthma. Not pregnant. No history of liver disease.'),
                         {'asthma_copd': 'no', 'pregnancy': 'no', 'liver_disease': 'no'})

    def test_negation_elsewhere_in_sentence_does_not_cancel_a_positive(self):
        self.assertEqual(values('No allergies and I have asthma since childhood'), {'asthma_copd': 'yes'})

    def test_sinhala_positive_and_negative(self):
        self.assertEqual(values('මට ඇදුම තියෙනවා'), {'asthma_copd': 'yes'})
        self.assertEqual(values('මම ගැබිණි මවක්'), {'pregnancy': 'yes'})
        self.assertEqual(values('ඇදුම නෑ'), {'asthma_copd': 'no'})
        self.assertEqual(values('වකුගඩු රෝගයක් නැහැ'), {'kidney_disease': 'no'})
        self.assertEqual(values('අක්මා රෝගයක් තියෙනවා'), {'liver_disease': 'yes'})

    def test_family_history_and_kidney_stones_are_not_the_patients_condition(self):
        self.assertEqual(values('My mother has asthma'), {})
        self.assertEqual(values('අම්මාට ඇදුම තියෙනවා'), {})
        self.assertEqual(values('Had kidney stones last year'), {})
        self.assertEqual(values('වකුගඩු ගල් තිබුණා'), {})

    def test_positive_wins_and_evidence_is_kept(self):
        found = detect_conditions('No asthma before. Now asthma attacks at night.')
        self.assertEqual(found['asthma_copd']['value'], 'yes')
        self.assertIn('asthma attacks', found['asthma_copd']['evidence'])

    def test_empty_or_non_text(self):
        self.assertEqual(detect_conditions(''), {})
        self.assertEqual(detect_conditions(None), {})


class StoredAnalysisTests(SimpleTestCase):
    def payload(self, complaint, flag=None):
        return {'member1': {
            'raw_output': {'payload': {'transcript_summary': 'Live consultation voice analysis.',
                                       'extracted_clinical_notes': {'chief_complaint': complaint}}},
            'reported_assessments': {'pregnant_or_breastfeeding': flag},
        }}

    def test_reads_transcript_and_structured_pregnancy_flag(self):
        found = reported_conditions(self.payload('Fever for 2 days. I have asthma.', flag=True))
        self.assertEqual(found['asthma_copd']['value'], 'yes')
        self.assertEqual(found['pregnancy']['value'], 'yes')

    def test_structured_false_flag_does_not_override_transcript(self):
        self.assertEqual(reported_conditions(self.payload('She is pregnant', flag=False))['pregnancy']['value'], 'yes')
        self.assertEqual(reported_conditions(self.payload('Fever', flag=False))['pregnancy']['value'], 'no')

    def test_malformed_payload(self):
        self.assertEqual(reported_conditions(None), {})
        self.assertEqual(reported_conditions({'member1': 'bad'}), {})


class ConditionReviewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.doctor = User.objects.create_user(username='cond-doctor', role='doctor', is_approved=True)
        cls.patient = User.objects.create_user(username='cond-adult', role='patient', is_approved=True)
        cls.visit = Consultation.objects.create(doctor=cls.doctor, patient=cls.patient, reason='Visit')

    def setUp(self):
        self.client = APIClient()
        self.client.force_login(self.doctor)

    def save(self, **extra):
        context = PatientContext.objects.filter(patient=self.patient).first()
        body = {'allergy_status': 'none', 'allergies': [], 'medicine_status': 'none', 'current_medicines': [],
                'reviewed': True, 'expected_updated_at': context.updated_at.isoformat() if context else None, **extra}
        return self.client.post(f'/api/prescription/consultations/{self.visit.pk}/patient-context/', body, format='json')

    def test_conditions_saved_with_visit_and_missing_codes_are_unknown(self):
        response = self.save(conditions={'asthma_copd': 'yes', 'pregnancy': 'no'})
        self.assertEqual(response.status_code, 200, response.content)
        saved = PatientContext.objects.get(patient=self.patient).provenance['clinical_conditions']
        self.assertEqual(saved['values'], {'asthma_copd': 'yes', 'pregnancy': 'no',
                                           'kidney_disease': 'unknown', 'liver_disease': 'unknown'})
        self.assertEqual(saved['consultation_id'], str(self.visit.pk))
        self.assertEqual(saved['reviewed_by'], self.doctor.pk)
        self.assertIn('clinical_conditions', Revision.objects.latest('recorded_at').changed_fields)

    def test_conditions_kept_when_not_resent(self):
        self.save(conditions={'kidney_disease': 'yes'})
        self.assertEqual(self.save().status_code, 200)
        saved = PatientContext.objects.get(patient=self.patient).provenance['clinical_conditions']
        self.assertEqual(saved['values']['kidney_disease'], 'yes')

    def test_invalid_conditions_rejected(self):
        self.assertEqual(self.save(conditions={'diabetes': 'yes'}).status_code, 400)
        self.assertEqual(self.save(conditions={'asthma_copd': 'maybe'}).status_code, 400)

    def test_analysis_response_includes_reported_conditions(self):
        analysis = Analysis(consultation=self.visit, payload={'member1': {'raw_output': {'payload': {
            'extracted_clinical_notes': {'chief_complaint': 'I have liver disease'}}}}})
        data = ConsultationAnalysisSerializer(analysis).data
        self.assertEqual(data['reported_conditions']['liver_disease']['value'], 'yes')
