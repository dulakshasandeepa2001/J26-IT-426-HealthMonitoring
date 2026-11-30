"""Live-queue handoff: dashboard voice analysis -> Member 1 v2.1 envelope.

The doctor dashboard produces a free-form voice analysis. The prescription
workspace only trusts the strict v2.1 contract, so this module copies the
supported fields into that shape and drops everything else. Nothing here
confirms a diagnosis: the doctor still confirms it in the workspace.
"""

from django.utils import timezone

from .member1_v21 import symptom_code

SEVERITIES = ('mild', 'moderate', 'severe', 'unknown')
# Codes produced by the voice model (or typed variants) -> six handoff codes.
CONDITION_ALIASES = {
    'influenza': 'influenza', 'flu': 'influenza', 'seasonal_influenza': 'influenza',
    'chickenpox': 'chickenpox', 'chicken_pox': 'chickenpox', 'varicella': 'chickenpox',
    'measles': 'measles', 'rubeola': 'measles',
    'mumps': 'mumps',
    'viral_conjunctivitis': 'viral_conjunctivitis', 'conjunctivitis': 'viral_conjunctivitis', 'pink_eye': 'viral_conjunctivitis',
    'viral_gastroenteritis': 'viral_gastroenteritis', 'gastroenteritis': 'viral_gastroenteritis',
}
VITAL_KEYS = {
    'temperature': 'temperature', 'blood_pressure': 'blood_pressure', 'heart_rate': 'heart_rate',
    'oxygen_saturation': 'oxygen_saturation', 'spo2': 'oxygen_saturation', 'respiratory_rate': 'respiratory_rate',
}


def _text(value, limit):
    return value.strip()[:limit] if isinstance(value, str) else ''


def _score(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0.0
    return min(max(number, 0.0), 1.0) if number == number else 0.0  # NaN -> 0


def _severity(value):
    value = _text(value, 20).lower()
    return value if value in SEVERITIES else 'unknown'


def _condition_code(value):
    raw = _text(value, 50).lower().replace(' ', '_').replace('-', '_')
    return CONDITION_ALIASES.get(raw, raw)


def _diagnosis(item):
    code = _condition_code(item.get('condition_code'))
    if not code or not code[0].isalpha() or not all(ch.isalnum() or ch == '_' for ch in code):
        return None
    return {
        'condition_code': code,
        'condition_label': _text(item.get('condition_label'), 200) or code.replace('_', ' ').title(),
        'confidence': _score(item.get('confidence')),
    }


def _string_list(values, limit, size):
    if not isinstance(values, list):
        return []
    result = []
    for value in values:
        text = _text(value, size)
        if text and text not in result:
            result.append(text)
    return result[:limit]


def _symptoms(items):
    symptoms, seen = [], set()
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        label = _text(item.get('symptom_label') or item.get('symptom') or str(item.get('symptom_code') or '').replace('_', ' '), 200)
        if not label:
            continue
        candidate = {
            'symptom': label, 'present': True,
            'duration': _text(item.get('duration'), 100) or None,
            'severity': _severity(item.get('severity')),
            'confidence': _score(item.get('confidence')),
        }
        # The v2.1 contract rejects two rows with the same symptom identity.
        identity = symptom_code(candidate) or ' '.join(label.casefold().split())
        if identity in seen:
            continue
        seen.add(identity)
        symptoms.append(candidate)
    return symptoms[:50]


def build_envelope(analysis, consultation, *, selected_condition=None, language='en'):
    """Return a v2.1 envelope for `consultation`, or None if nothing usable."""
    if not isinstance(analysis, dict):
        return None
    primary = _diagnosis(selected_condition) if isinstance(selected_condition, dict) else None
    if primary is None and isinstance(analysis.get('primary_diagnosis'), dict):
        primary = _diagnosis(analysis['primary_diagnosis'])
    if primary is None:
        return None
    severity = _severity((analysis.get('primary_diagnosis') or {}).get('severity_level'))
    primary['severity_level'] = severity

    differentials, codes = [], {primary['condition_code']}
    candidates = [analysis.get('primary_diagnosis'), *(analysis.get('differential_diagnoses') or [])]
    for item in candidates:
        diagnosis = _diagnosis(item) if isinstance(item, dict) else None
        if diagnosis and diagnosis['condition_code'] not in codes:
            codes.add(diagnosis['condition_code'])
            differentials.append(diagnosis)

    notes = analysis.get('extracted_clinical_notes') if isinstance(analysis.get('extracted_clinical_notes'), dict) else {}
    raw_vitals = analysis.get('clinical_vitals') or notes.get('vital_signs_mentioned') or {}
    vitals = {}
    for key, target in VITAL_KEYS.items():
        value = raw_vitals.get(key) if isinstance(raw_vitals, dict) else None
        if value not in (None, '') and target not in vitals:
            vitals[target] = str(value)[:100]

    transcript = _text(analysis.get('transcript_summary'), 5000) or 'Live consultation voice analysis.'
    return {
        'schema_version': '2.1', 'status': 'success', 'source': 'component_1', 'is_demo': False,
        'model_version': 'meditrack-voice-dashboard-v1', 'review_status': 'unconfirmed',
        'analysis_reference': f'LIVE-QUEUE-{consultation.pk}',
        'consultation_id': str(consultation.pk),
        'patient_id': consultation.patient_id, 'doctor_id': consultation.doctor_id,
        'timestamp': timezone.now().isoformat(),
        'payload': {
            'audio_metadata': {
                'duration_seconds': 0,
                'language': language if language in ('en', 'si', 'ta') else 'en',
                'audio_quality': 'unknown',
            },
            'transcript_summary': transcript,
            'extracted_symptoms': _symptoms(analysis.get('extracted_symptoms')),
            'primary_diagnosis': primary,
            'differential_diagnoses': differentials[:10],
            'extracted_clinical_notes': {
                'chief_complaint': _text(notes.get('chief_complaint'), 2000) or transcript[:2000],
                'patient_reported_allergies': _string_list(notes.get('patient_reported_allergies'), 50, 200),
                'patient_current_medications': _string_list(notes.get('patient_current_medications'), 50, 200),
                'vital_signs_mentioned': vitals,
            },
            'suggested_treatment_categories': _string_list(analysis.get('suggested_treatment_categories'), 20, 200),
            'red_flags': {'assessment_status': 'not_assessed', 'items': []},
        },
    }
