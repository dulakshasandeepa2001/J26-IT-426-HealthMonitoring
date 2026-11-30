from decimal import Decimal

from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from prescription_context.models import (
    PrescriptionContextConsultation as Consultation,
    PrescriptionContextConsultationanalysis as Analysis,
    PrescriptionContextPatientcontext as PatientContext,
)
from prescription_context.patient_data import patient_age_months
from prescription_context.reported_conditions import CONDITIONS as PATIENT_CONDITIONS, _texts
from prescription_context.views import DoctorAccess
from prescription_context.voice_handoff import CONDITION_ALIASES
from .formulary import CONDITIONS, content_hash, formulary_version, load_formulary
from .ranking import model_info
from .safety import PatientFacts, screen_condition, screen_medicine
from .voice_scope import findings_from


class FormularyView(DoctorAccess, APIView):
    """Read-only clinical formulary for approved doctors."""

    def get(self, request):
        data = load_formulary()
        return Response({**data, 'content_hash': content_hash(data)})


class ScreeningRequestSerializer(serializers.Serializer):
    # Free-text or formulary ids. Omitted: screen the candidates for the confirmed diagnosis.
    medicines = serializers.ListField(child=serializers.CharField(max_length=200), max_length=30, required=False)
    # Medicines already on the prescription pad, for interaction and duplicate checks.
    selected = serializers.ListField(child=serializers.CharField(max_length=200), max_length=30, required=False, default=list)
    # Weight entered for this screening only (adults, when a weight-based medicine needs it).
    weight_kg = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=Decimal('0.5'),
                                         max_value=Decimal('300'), required=False, allow_null=True)


def confirmed_condition(consultation):
    diagnosis = consultation.diagnoses.order_by('-confirmed_at', '-id').first()
    if diagnosis is None:
        return None, None
    # A typed diagnosis is stored as code "MANUAL" with the name in the label, so try both.
    for value in (diagnosis.condition_code, diagnosis.condition_label):
        raw = (value or '').strip().lower().replace(' ', '_').replace('-', '_')
        code = CONDITION_ALIASES.get(raw, raw)
        if code in CONDITIONS:
            return diagnosis, code
    return diagnosis, None


def consultation_findings(consultation):
    """Symptoms heard in this visit's voice consultation (voice_scope finding codes), or None
    when the visit has no transcript (the ranking then treats symptoms as unknown, not absent)."""
    analysis = Analysis.objects.filter(consultation=consultation).first()
    texts = _texts(analysis.payload) if analysis else []
    if not texts:
        return None
    found, _ = findings_from({'transcript_summary': ' '.join(texts)})
    return found


def patient_facts(consultation, context, weight_override):
    provenance = context.provenance
    record = provenance.get('clinical_conditions') or {}
    values = dict(record.get('values') or {})
    if record.get('consultation_id') != str(consultation.pk):
        values['pregnancy'] = 'unknown'  # pregnancy is asked again at every visit
    conditions = {code: values.get(code, 'unknown') for code in PATIENT_CONDITIONS}
    if weight_override is not None:
        weight, weight_source = float(weight_override), 'entered_for_screening'
    elif context.weight is not None:
        weight = float(context.weight)
        weight_source = 'this_visit' if provenance.get('weight_recorded_consultation') == str(consultation.pk) else 'earlier_visit'
    else:
        weight, weight_source = None, None
    facts = PatientFacts(
        age_months=patient_age_months(consultation.patient.birthday), weight_kg=weight,
        allergy_status=context.allergy_status, allergies=tuple(context.allergies),
        medicine_status=context.medicine_status, current_medicines=tuple(context.current_medicines),
        conditions=conditions,
    )
    return facts, weight_source


class MedicineScreeningView(DoctorAccess, APIView):
    """Screen medicines for one consultation using the reviewed Step 2 record.

    Read-only: nothing is saved. Requires Step 2 to be saved for this visit, and a
    confirmed diagnosis unless specific medicines are given.
    """

    def post(self, request, consultation_id):
        consultation = get_object_or_404(Consultation.objects.select_related('patient'), pk=consultation_id, doctor=request.user)
        body = ScreeningRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        context = PatientContext.objects.filter(patient=consultation.patient).first()
        if context is None or context.provenance.get('last_reviewed_consultation') != str(consultation.pk):
            return Response({'detail': 'Save the patient information (Step 2) for this visit before screening medicines.',
                             'code': 'patient_information_not_reviewed'}, status=409)
        diagnosis, condition_code = confirmed_condition(consultation)
        medicines = data.get('medicines')
        if medicines is None and diagnosis is None:
            return Response({'detail': 'Confirm the diagnosis (Step 3) before ranking medicines.',
                             'code': 'diagnosis_not_confirmed'}, status=409)
        facts, weight_source = patient_facts(consultation, context, data.get('weight_kg'))
        formulary = load_formulary()
        if medicines is None:
            results = screen_condition(condition_code, facts, selected=data['selected'],
                                       findings=consultation_findings(consultation)) if condition_code else []
        else:
            candidates = {c['medicine']: c for c in formulary['conditions'][condition_code]['candidates']} if condition_code else {}
            results = []
            for text in medicines:
                others = [item for item in data['selected'] if item != text]
                result = screen_medicine(text, facts, condition_code=condition_code, others=others)
                meta = candidates.get(result['medicine'])
                if meta:
                    result['candidate'] = {key: meta.get(key) for key in ('priority', 'purpose', 'when')}
                    result['findings'] = [f for f in result['findings'] if not f['message'].startswith('Not a listed candidate')]
                results.append(result)
        condition = formulary['conditions'].get(condition_code) if condition_code else None
        return Response({
            'formulary': formulary_version(), 'disclaimer': formulary['disclaimer'],
            'status': 'ok' if condition_code or medicines is not None else 'unsupported',
            'diagnosis': {'code': condition_code, 'label': diagnosis.condition_label if diagnosis else None,
                          'supported': condition_code is not None},
            'patient': {
                'age_months': facts.age_months, 'weight_kg': facts.weight_kg, 'weight_source': weight_source,
                'allergy_status': facts.allergy_status, 'allergies': list(facts.allergies),
                'medicine_status': facts.medicine_status, 'current_medicines': list(facts.current_medicines),
                'conditions': facts.conditions,
            },
            'results': results,
            # Facts about the ranking model, shown only inside "AI Explanation" (None: guideline order was used).
            'ranking_model': model_info() if medicines is None and any('ranking' in r for r in results) else None,
            'summary': {status: sum(r['status'] == status for r in results) for status in ('ok', 'caution', 'blocked', 'unrecognised')},
            'guidance': {key: condition[key] for key in ('advice', 'red_flags', 'not_recommended')} if condition else None,
        })
