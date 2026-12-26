import json
import math
from datetime import timedelta
from pathlib import Path
from typing import Any
from django.utils import timezone

MODELS_PATH = Path(__file__).resolve().parent / 'data' / 'models.json'


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in meters between two WGS84 points."""
    r = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def _load_models() -> dict[str, Any]:
    if not MODELS_PATH.exists():
        return {}
    with MODELS_PATH.open('r', encoding='utf-8') as handle:
        data = json.load(handle)
    return data.get('models', {})


def _sigmoid(x: float) -> float:
    if x >= 0:
        z = math.exp(-x)
        return 1.0 / (1.0 + z)
    z = math.exp(x)
    return z / (1.0 + z)


def score_feature_vector(model_spec: dict[str, Any], features: list[float]) -> float | None:
    """Run logistic regression inference using pre-trained means, scales, and weights."""
    means = model_spec.get('means') or []
    scales = model_spec.get('scales') or []
    weights = model_spec.get('weights') or []
    if not means or len(means) != len(features) or len(weights) != len(features) + 1:
        return None

    logit = float(weights[0])
    for idx, val in enumerate(features):
        scale = float(scales[idx]) if scales[idx] else 1.0
        z = (float(val) - float(means[idx])) / scale
        logit += float(weights[idx + 1]) * z
    return round(_sigmoid(logit), 4)


def get_active_source_episodes(user=None):
    """Return active infectious episodes whose infectious_until has not expired."""
    from exposure_ml.models import ConfirmedInfectionEpisode

    now = timezone.now()
    qs = ConfirmedInfectionEpisode.objects.filter(
        is_active=True,
        infectious_until__gte=now,
    )
    if user is not None:
        qs = qs.exclude(patient=user)
    return qs


def treatment_decay_weight(episode, contact_time) -> float:
    """Transmission risk drops after the source patient starts treatment."""
    if contact_time <= episode.diagnosed_at:
        return 1.0
    days_since_treatment = (contact_time - episode.diagnosed_at).total_seconds() / 86400.0
    if days_since_treatment <= 1.0:
        return 0.8
    if days_since_treatment <= 2.0:
        return 0.5
    return 0.25


def compute_user_exposure_analyses(user) -> list[dict[str, Any]]:
    """
    Match the user's real location samples against active ConfirmedInfectionEpisode
    source patients within their [infectious_from, infectious_until] windows,
    computing overlap duration (minutes), closest distance, and treatment-decayed ML score.
    """
    from exposure_ml.models import ExposureAnalysis, ExposureLocationSample

    now = timezone.now()
    user_samples = list(
        ExposureLocationSample.objects.filter(user=user, data_mode='real')
        .order_by('-recorded_at')[:300]
    )
    if not user_samples:
        return []

    active_episodes = list(get_active_source_episodes(user).select_related('patient'))

    # Group overlaps by normalized disease_code
    disease_stats: dict[str, dict[str, Any]] = {}

    for episode in active_episodes:
        source_samples = list(
            ExposureLocationSample.objects.filter(
                user=episode.patient,
                data_mode='real',
                recorded_at__gte=episode.infectious_from,
                recorded_at__lte=episode.infectious_until,
            ).only('latitude', 'longitude', 'recorded_at', 'accuracy_m')[:300]
        )
        if not source_samples:
            continue

        code = episode.disease_code.strip().lower()
        stat = disease_stats.setdefault(
            code,
            {
                'source_ids': set(),
                'overlap_buckets': set(),
                'weighted_overlaps': 0.0,
                'min_distance_m': None,
                'latest_contact': None,
            },
        )

        for mine in user_samples:
            for src in source_samples:
                dt_sec = abs((mine.recorded_at - src.recorded_at).total_seconds())
                if dt_sec > 3600:
                    continue
                dist = haversine_meters(mine.latitude, mine.longitude, src.latitude, src.longitude)
                radius = max(50.0, (mine.accuracy_m or 0.0) + (src.accuracy_m or 0.0))
                if dist <= radius:
                    weight = treatment_decay_weight(episode, mine.recorded_at)
                    stat['source_ids'].add(episode.patient_id)
                    # 5-minute time buckets to estimate contact duration
                    bucket = int(mine.recorded_at.timestamp() // 300)
                    stat['overlap_buckets'].add((episode.patient_id, bucket))
                    stat['weighted_overlaps'] += weight
                    if stat['min_distance_m'] is None or dist < stat['min_distance_m']:
                        stat['min_distance_m'] = dist
                    if stat['latest_contact'] is None or mine.recorded_at > stat['latest_contact']:
                        stat['latest_contact'] = mine.recorded_at

    models = _load_models()
    results: list[dict[str, Any]] = []

    target_diseases = set(models.keys()) | set(disease_stats.keys())
    for disease_code in sorted(target_diseases):
        stat = disease_stats.get(disease_code)
        spec = models.get(disease_code) or models.get('influenza')
        if not spec:
            continue
        means = spec.get('means') or []
        if len(means) != 15:
            continue

        source_count = len(stat['source_ids']) if stat else 0
        duration_min = len(stat['overlap_buckets']) * 5 if stat else 0
        weighted_hits = round(stat['weighted_overlaps'], 2) if stat else 0.0
        min_dist = round(stat['min_distance_m'], 1) if (stat and stat['min_distance_m'] is not None) else None
        days_ago = (
            round((now - stat['latest_contact']).total_seconds() / 86400.0, 1)
            if (stat and stat['latest_contact'])
            else None
        )

        features = list(means)
        features[3] = float(source_count)
        features[4] = float(weighted_hits)
        features[12] = float(len(user_samples))
        score = score_feature_vector(spec, features) if weighted_hits > 0 else 0.05

        summary = {
            'samples_evaluated': len(user_samples),
            'proximity_overlaps': int(round(weighted_hits)),
            'exposure_duration_minutes': duration_min,
            'unique_nearby_users': source_count,
            'closest_distance_m': min_dist,
            'days_since_exposure': days_ago,
        }

        analysis, _ = ExposureAnalysis.objects.update_or_create(
            user=user,
            disease_code=disease_code,
            data_mode='real',
            defaults={
                'model_score': score,
                'model_version': 'matara-logistic-v2-decayed',
                'exposure_summary': summary,
            },
        )
        results.append({
            'id': analysis.id,
            'disease_code': analysis.disease_code,
            'analysed_at': analysis.analysed_at.isoformat(),
            'model_score': analysis.model_score,
            'model_version': analysis.model_version,
            'exposure_summary': analysis.exposure_summary,
            'data_mode': analysis.data_mode,
        })

    return results


def compute_disease_hotspots(lat: float, lon: float, radius_km: float = 5.0) -> list[dict[str, Any]]:
    """
    Aggregate active infectious episodes' recent GPS locations into ~400m anonymized grid cells.
    Never returns individual patient IDs or exact coordinates.
    """
    from exposure_ml.models import ExposureLocationSample

    active_episodes = list(get_active_source_episodes().select_related('patient'))
    if not active_episodes:
        return []

    grid_deg = 0.0036  # ~400m grid cell
    cells: dict[tuple[int, int, str], dict[str, Any]] = {}
    now = timezone.now()

    for episode in active_episodes:
        samples = ExposureLocationSample.objects.filter(
            user=episode.patient,
            data_mode='real',
            recorded_at__gte=episode.infectious_from,
            recorded_at__lte=episode.infectious_until,
        ).only('latitude', 'longitude', 'recorded_at')[:150]

        code = episode.disease_code.strip().lower()
        weight = treatment_decay_weight(episode, now)

        for s in samples:
            dist_from_user = haversine_meters(lat, lon, s.latitude, s.longitude)
            if dist_from_user > radius_km * 1000.0:
                continue

            gx = round(s.latitude / grid_deg)
            gy = round(s.longitude / grid_deg)
            key = (gx, gy, code)
            cell = cells.setdefault(
                key,
                {
                    'disease_code': code,
                    'center_lat': round(gx * grid_deg, 5),
                    'center_lon': round(gy * grid_deg, 5),
                    'patient_ids': set(),
                    'weighted_score': 0.0,
                    'latest_at': s.recorded_at,
                },
            )
            if episode.patient_id not in cell['patient_ids']:
                cell['patient_ids'].add(episode.patient_id)
                cell['weighted_score'] += weight
            if s.recorded_at > cell['latest_at']:
                cell['latest_at'] = s.recorded_at

    hotspots: list[dict[str, Any]] = []
    for (gx, gy, code), cell in cells.items():
        w = round(cell['weighted_score'], 2)
        case_count = len(cell['patient_ids'])
        dist_m = round(haversine_meters(lat, lon, cell['center_lat'], cell['center_lon']))

        if w >= 3.0 or case_count >= 4:
            risk_level = 'critical'
            radius_m = 600
        elif w >= 1.5 or case_count >= 2:
            risk_level = 'high'
            radius_m = 450
        else:
            risk_level = 'moderate'
            radius_m = 300

        hotspots.append({
            'zone_id': f'{code}-{gx}-{gy}',
            'disease_code': code,
            'center_lat': cell['center_lat'],
            'center_lon': cell['center_lon'],
            'radius_m': radius_m,
            'distance_from_user_m': dist_m,
            'risk_level': risk_level,
            'density_score': w,
            'updated_at': cell['latest_at'].isoformat(),
            'advisory': f'Active {code.replace("_", " ")} risk zone (~{radius_m}m radius). Wear a mask / avoid crowded indoor stays.',
        })

    risk_rank = {'critical': 0, 'high': 1, 'moderate': 2}
    hotspots.sort(key=lambda h: (risk_rank.get(h['risk_level'], 9), h['distance_from_user_m']))
    return hotspots
