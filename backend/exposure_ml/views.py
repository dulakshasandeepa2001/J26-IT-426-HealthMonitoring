import json
from datetime import datetime, timedelta, timezone as dt_timezone
from django.http import JsonResponse
from django.utils import timezone
from rest_framework.decorators import api_view
from accounts.models import User
from exposure_ml.models import (
    ConfirmedInfectionEpisode,
    ExposureAnalysis,
    ExposureConsent,
    ExposureLocationSample,
)
from exposure_ml.scorer import (
    compute_disease_hotspots,
    compute_user_exposure_analyses,
)


def _require_authenticated_user(request):
    user = getattr(request, 'user', None)
    if user is None or not getattr(user, 'is_authenticated', False):
        return None
    return user


@api_view(['GET', 'PUT'])
def exposure_consent(request):
    """GET/PUT /api/exposure/consent/ — Manage user location tracking consent."""
    user = _require_authenticated_user(request)
    if not user:
        return JsonResponse({'error': 'Authentication required'}, status=401)

    consent, _ = ExposureConsent.objects.get_or_create(user=user)
    if request.method == 'PUT':
        try:
            data = json.loads(request.body) if request.body else {}
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON'}, status=400)
        if not isinstance(data.get('granted'), bool):
            return JsonResponse({'error': 'granted boolean is required'}, status=400)
        consent.granted = data['granted']
        consent.save(update_fields=['granted', 'updated_at'])

    return JsonResponse({'granted': consent.granted}, status=200)


@api_view(['GET', 'POST'])
def exposure_locations(request):
    """
    GET /api/exposure/locations/?data_mode=real — Load user's saved location history.
    POST /api/exposure/locations/ — Upload GPS batch (max 500) and run backend ML exposure scoring.
    """
    user = _require_authenticated_user(request)
    if not user:
        return JsonResponse({'error': 'Authentication required'}, status=401)

    if request.method == 'GET':
        rows = ExposureLocationSample.objects.filter(user=user, data_mode='real').order_by('-recorded_at')[:500]
        payload = [
            {
                'client_record_id': row.client_record_id,
                'latitude': row.latitude,
                'longitude': row.longitude,
                'recorded_at': row.recorded_at.isoformat(),
                'accuracy_m': row.accuracy_m,
                'data_mode': row.data_mode,
            }
            for row in rows
        ]
        return JsonResponse(payload, safe=False, status=200)


@api_view(['POST'])
def confirm_diagnosis(request):
    """POST /api/exposure/confirm-diagnosis/ — Record a doctor-confirmed infectious episode."""
    try:
        data = json.loads(request.body) if request.body else {}
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    patient_id = data.get('patient_id')
    patient_username = (data.get('patient_username') or '').strip()
    doctor_id = (data.get('doctor_id') or '').strip()
    disease_raw = (data.get('disease_code') or '').strip()

    if not disease_raw:
        return JsonResponse({'error': 'disease_code is required'}, status=400)

    patient = None
    if patient_id is not None:
        patient = User.objects.filter(id=patient_id).first()
    if patient is None and patient_username:
        patient = User.objects.filter(username=patient_username).first()

    if patient is None:
        return JsonResponse({'error': 'Patient not found'}, status=404)

    disease_code = disease_raw.lower().replace(' ', '_')
    days_before = max(0, min(7, int(data.get('infectious_days_before') or 2)))
    days_after = max(1, min(14, int(data.get('infectious_days_after') or 3)))

    now = timezone.now()
    episode = ConfirmedInfectionEpisode.objects.create(
        patient=patient,
        doctor_id=doctor_id,
        disease_code=disease_code,
        infectious_from=now - timedelta(days=days_before),
        infectious_until=now + timedelta(days=days_after),
        is_active=True,
    )

    return JsonResponse(
        {
            'message': 'Confirmed infection episode recorded.',
            'episode': {
                'id': episode.id,
                'patient_id': patient.id,
                'disease_code': episode.disease_code,
                'doctor_id': episode.doctor_id,
                'infectious_from': episode.infectious_from.isoformat(),
                'infectious_until': episode.infectious_until.isoformat(),
                'is_active': episode.is_active,
            },
        },
        status=201,
    )


@api_view(['GET'])
def exposure_hotspots(request):
    """GET /api/exposure/hotspots/?lat=...&lon=...&radius_km=5 — Anonymized disease risk zones."""
    try:
        lat = float(request.GET.get('lat', '6.9147'))
        lon = float(request.GET.get('lon', '79.8617'))
        radius_km = max(0.5, min(50.0, float(request.GET.get('radius_km', '5.0'))))
    except (TypeError, ValueError):
        return JsonResponse({'error': 'Invalid lat, lon, or radius_km'}, status=400)

    zones = compute_disease_hotspots(lat=lat, lon=lon, radius_km=radius_km)
    return JsonResponse(
        {
            'center': {'lat': lat, 'lon': lon},
            'radius_km': radius_km,
            'hotspots': zones,
        },
        status=200,
    )

    try:
        data = json.loads(request.body) if request.body else {}
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON'}, status=400)

    samples = data.get('samples')
    if not isinstance(samples, list):
        return JsonResponse({'error': 'samples list is required'}, status=400)

    acknowledged_ids: list[str] = []
    for item in samples[:500]:
        if not isinstance(item, dict):
            continue
        cid = str(item.get('client_record_id') or '').strip()
        if not cid:
            continue
        try:
            lat = float(item['latitude'])
            lon = float(item['longitude'])
            acc = float(item.get('accuracy_m') or 0.0)
            rec_raw = str(item['recorded_at'])
            rec_dt = datetime.fromisoformat(rec_raw.replace('Z', '+00:00'))
            if rec_dt.tzinfo is None:
                rec_dt = rec_dt.replace(tzinfo=dt_timezone.utc)
        except (KeyError, TypeError, ValueError):
            continue

        ExposureLocationSample.objects.get_or_create(
            user=user,
            client_record_id=cid,
            defaults={
                'latitude': lat,
                'longitude': lon,
                'recorded_at': rec_dt,
                'accuracy_m': acc,
                'data_mode': 'real',
            },
        )
        acknowledged_ids.append(cid)

    if acknowledged_ids:
        compute_user_exposure_analyses(user)

    return JsonResponse(
        {
            'saved': len(acknowledged_ids),
            'acknowledged_ids': acknowledged_ids,
        },
        status=200,
    )


@api_view(['GET'])
def exposure_analyses(request):
    """GET /api/exposure/analyses/?data_mode=real — Return backend-computed exposure ML scores."""
    user = _require_authenticated_user(request)
    if not user:
        return JsonResponse({'error': 'Authentication required'}, status=401)

    rows = ExposureAnalysis.objects.filter(user=user, data_mode='real').order_by('-analysed_at')
    if not rows.exists():
        compute_user_exposure_analyses(user)
        rows = ExposureAnalysis.objects.filter(user=user, data_mode='real').order_by('-analysed_at')

    payload = [
        {
            'id': row.id,
            'disease_code': row.disease_code,
            'analysed_at': row.analysed_at.isoformat(),
            'model_score': row.model_score,
            'model_version': row.model_version,
            'exposure_summary': row.exposure_summary,
            'data_mode': row.data_mode,
        }
        for row in rows
    ]
    return JsonResponse(payload, safe=False, status=200)


@api_view(['POST'])
def confirm_diagnosis(request):
    """POST /api/exposure/confirm-diagnosis/ — Record a doctor-confirmed infectious episode."""
    try:
        data = json.loads(request.body) if request.body else {}
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    patient_id = data.get('patient_id')
    patient_username = (data.get('patient_username') or '').strip()
    doctor_id = (data.get('doctor_id') or '').strip()
    disease_raw = (data.get('disease_code') or '').strip()

    if not disease_raw:
        return JsonResponse({'error': 'disease_code is required'}, status=400)

    patient = None
    if patient_id is not None:
        patient = User.objects.filter(id=patient_id).first()
    if patient is None and patient_username:
        patient = User.objects.filter(username=patient_username).first()

    if patient is None:
        return JsonResponse({'error': 'Patient not found'}, status=404)

    disease_code = disease_raw.lower().replace(' ', '_')
    days_before = max(0, min(7, int(data.get('infectious_days_before') or 2)))
    days_after = max(1, min(14, int(data.get('infectious_days_after') or 3)))

    now = timezone.now()
    episode = ConfirmedInfectionEpisode.objects.create(
        patient=patient,
        doctor_id=doctor_id,
        disease_code=disease_code,
        infectious_from=now - timedelta(days=days_before),
        infectious_until=now + timedelta(days=days_after),
        is_active=True,
    )

    return JsonResponse(
        {
            'message': 'Confirmed infection episode recorded.',
            'episode': {
                'id': episode.id,
                'patient_id': patient.id,
                'disease_code': episode.disease_code,
                'doctor_id': episode.doctor_id,
                'infectious_from': episode.infectious_from.isoformat(),
                'infectious_until': episode.infectious_until.isoformat(),
                'is_active': episode.is_active,
            },
        },
        status=201,
    )


@api_view(['GET'])
def exposure_hotspots(request):
    """GET /api/exposure/hotspots/?lat=...&lon=...&radius_km=5 — Anonymized disease risk zones."""
    try:
        lat = float(request.GET.get('lat', '6.9147'))
        lon = float(request.GET.get('lon', '79.8617'))
        radius_km = max(0.5, min(50.0, float(request.GET.get('radius_km', '5.0'))))
    except (TypeError, ValueError):
        return JsonResponse({'error': 'Invalid lat, lon, or radius_km'}, status=400)

    zones = compute_disease_hotspots(lat=lat, lon=lon, radius_km=radius_km)
    return JsonResponse(
        {
            'center': {'lat': lat, 'lon': lon},
            'radius_km': radius_km,
            'hotspots': zones,
        },
        status=200,
    )
