import json
from django.db.utils import OperationalError, ProgrammingError
from django.http import JsonResponse
from rest_framework.decorators import api_view
from triage.models import PatientVitalsAssessment
from triage.ai_detector import analyze_patient_vitals
from triage.video_ppg import analyze_ppg_video_bytes


def _get_patient_exposure_alerts(patient_id: int | None, patient_username: str) -> list[dict]:
    try:
        from accounts.models import User
        from exposure_ml.models import ExposureAnalysis

        user = None
        if patient_id is not None:
            user = User.objects.filter(id=patient_id).first()
        if user is None and patient_username:
            user = User.objects.filter(username=patient_username).first()
        if user is None:
            return []

        analyses = ExposureAnalysis.objects.filter(user=user, data_mode='real').order_by('-model_score')
        alerts: list[dict] = []
        for row in analyses:
            summary = row.exposure_summary or {}
            overlaps = summary.get('proximity_overlaps') or 0
            if overlaps <= 0:
                continue
            dur = summary.get('exposure_duration_minutes') or 0
            dist = summary.get('closest_distance_m')
            days = summary.get('days_since_exposure')
            disease_label = row.disease_code.replace('_', ' ').title()
            dist_part = f' within {dist}m' if dist is not None else ''
            days_part = f' ({days}d ago)' if days is not None else ''
            alerts.append({
                'disease_code': row.disease_code,
                'exposure_duration_minutes': dur,
                'closest_distance_m': dist,
                'days_since_exposure': days,
                'model_score': row.model_score,
                'message': f'Exposed ~{dur} min to confirmed {disease_label}{dist_part}{days_part}',
            })
        return alerts
    except Exception:
        return []


URGENCY_ORDER = {'critical': 0, 'high': 1, 'moderate': 2, 'low': 3}


def _serialize_assessment(item: PatientVitalsAssessment) -> dict:
    return {
        'id': item.id,
        'patient_username': item.patient_username,
        'patient_id': item.patient_id,
        'doctor_id': item.doctor_id,
        'symptoms': item.symptoms,
        'symptom_duration_days': item.symptom_duration_days,
        'allergies': item.allergies,
        'notes': item.notes,
        'heart_rate_bpm': item.heart_rate_bpm,
        'hrv_ms': item.hrv_ms,
        'ppg_confidence': item.ppg_confidence,
        'ppg_duration_sec': item.ppg_duration_sec,
        'measurement_source': item.measurement_source,
        'body_temp_c': item.body_temp_c,
        'bp_systolic': item.bp_systolic,
        'bp_diastolic': item.bp_diastolic,
        'spo2_percent': item.spo2_percent,
        'urgency_level': item.urgency_level,
        'detected_conditions': item.detected_conditions,
        'red_flags': item.red_flags,
        'ai_summary': item.ai_summary,
        'ai_provider': item.ai_provider,
        'status': item.status,
        'created_at': item.created_at.isoformat(),
        'exposure_alerts': _get_patient_exposure_alerts(item.patient_id, item.patient_username),
    }


def _opt_int(val):
    if val is None or val == '':
        return None
    return int(val)


def _opt_float(val):
    if val is None or val == '':
        return None
    return float(val)


@api_view(['POST'])
def analyze_ppg_video(request):
    """Analyze a 15-second fingertip + flash video for finger detection, BPM, HRV, and indicative BP."""
    try:
        video_file = request.FILES.get('video')
        if not video_file:
            return JsonResponse({'error': 'No video file uploaded (field: video).'}, status=400)

        ext = '.mp4'
        if getattr(video_file, 'name', '').lower().endswith('.mov'):
            ext = '.mov'

        result = analyze_ppg_video_bytes(video_file.read(), suffix=ext)
        return JsonResponse(result, status=200)
    except Exception as exc:
        return JsonResponse({'error': f'Failed to analyze PPG video: {exc}'}, status=500)


@api_view(['POST'])
def submit_triage(request):
    """Receive patient vitals + symptoms from mobile, run AI/rule detection, and store for doctor review."""
    try:
        data = json.loads(request.body)
        patient_username = (data.get('patient_username') or '').strip()
        if not patient_username:
            return JsonResponse({'error': 'patient_username is required'}, status=400)

        payload = {
            'patient_username': patient_username,
            'patient_id': _opt_int(data.get('patient_id')),
            'doctor_id': (data.get('doctor_id') or '').strip(),
            'symptoms': data.get('symptoms') if isinstance(data.get('symptoms'), list) else [],
            'symptom_duration_days': _opt_int(data.get('symptom_duration_days')) or 1,
            'allergies': (data.get('allergies') or '').strip(),
            'notes': (data.get('notes') or '').strip(),
            'heart_rate_bpm': _opt_int(data.get('heart_rate_bpm')),
            'hrv_ms': _opt_float(data.get('hrv_ms')),
            'ppg_confidence': _opt_float(data.get('ppg_confidence')),
            'ppg_duration_sec': _opt_int(data.get('ppg_duration_sec')) or 0,
            'measurement_source': (data.get('measurement_source') or 'camera_ppg_and_manual').strip(),
            'body_temp_c': _opt_float(data.get('body_temp_c')),
            'bp_systolic': _opt_int(data.get('bp_systolic')),
            'bp_diastolic': _opt_int(data.get('bp_diastolic')),
            'spo2_percent': _opt_int(data.get('spo2_percent')),
        }

        exposure_alerts = _get_patient_exposure_alerts(payload['patient_id'], payload['patient_username'])
        analysis = analyze_patient_vitals({**payload, 'exposure_alerts': exposure_alerts})
        assessment = PatientVitalsAssessment.objects.create(
            **payload,
            urgency_level=analysis['urgency_level'],
            detected_conditions=analysis['detected_conditions'],
            red_flags=analysis['red_flags'],
            ai_summary=analysis['ai_summary'],
            ai_provider=analysis['ai_provider'],
        )
        return JsonResponse(
            {
                'message': 'Patient vitals and triage assessment submitted.',
                'assessment': _serialize_assessment(assessment),
            },
            status=201,
        )
    except (ValueError, TypeError) as exc:
        return JsonResponse({'error': f'Invalid vitals input: {exc}'}, status=400)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)
    except Exception as exc:
        return JsonResponse({'error': f'Failed to submit triage: {exc}'}, status=500)


@api_view(['GET'])
def doctor_triage_queue(request):
    """List patient triage assessments for the doctor dashboard, ordered by urgency then newest."""
    try:
        doctor_id = (request.GET.get('doctor_id') or '').strip()
        status_filter = (request.GET.get('status') or '').strip()
        qs = PatientVitalsAssessment.objects.all()
        if doctor_id:
            qs = qs.filter(doctor_id__in=[doctor_id, ''])
        if status_filter:
            qs = qs.filter(status=status_filter)

        items = sorted(
            qs[:50],
            key=lambda x: (URGENCY_ORDER.get(x.urgency_level, 9), -x.created_at.timestamp()),
        )
        return JsonResponse({'assessments': [_serialize_assessment(item) for item in items]})
    except (ProgrammingError, OperationalError) as exc:
        if 'patient_vitals_assessments' in str(exc):
            return JsonResponse({'assessments': []}, status=200)
        return JsonResponse({'error': f'Failed to fetch triage queue: {exc}'}, status=500)
    except Exception as exc:
        return JsonResponse({'error': f'Failed to fetch triage queue: {exc}'}, status=500)


@api_view(['POST'])
def mark_triage_reviewed(request, assessment_id: int):
    """Mark a patient triage assessment as reviewed by the doctor."""
    try:
        assessment = PatientVitalsAssessment.objects.get(id=assessment_id)
        assessment.status = 'reviewed'
        assessment.save(update_fields=['status', 'updated_at'])
        return JsonResponse({'message': 'Marked as reviewed', 'assessment': _serialize_assessment(assessment)})
    except PatientVitalsAssessment.DoesNotExist:
        return JsonResponse({'error': 'Assessment not found'}, status=404)
    except Exception as exc:
        return JsonResponse({'error': f'Failed to update assessment: {exc}'}, status=500)
