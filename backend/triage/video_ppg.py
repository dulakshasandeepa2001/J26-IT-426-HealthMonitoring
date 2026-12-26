import math
import os
import tempfile
from typing import Any


def _analyze_red_series(samples: list[tuple[float, float]]) -> dict[str, Any]:
    """Extract heart rate (BPM) and HRV (RMSSD ms) from (time_ms, red_mean) samples."""
    if len(samples) < 40:
        return {'heart_rate_bpm': None, 'hrv_ms': None, 'confidence': 0.0, 'beat_count': 0}

    duration_ms = samples[-1][0] - samples[0][0]
    if duration_ms < 5000:
        return {'heart_rate_bpm': None, 'hrv_ms': None, 'confidence': 0.0, 'beat_count': 0}

    win = max(5, min(15, len(samples) // 10))
    detrended: list[tuple[float, float]] = []
    for i, (t, v) in enumerate(samples):
        s = max(0, i - win // 2)
        e = min(len(samples), i + (win + 1) // 2)
        mean_bg = sum(samples[k][1] for k in range(s, e)) / (e - s)
        detrended.append((t, v - mean_bg))

    vals = [x[1] for x in detrended]
    mean = sum(vals) / len(vals)
    std = math.sqrt(sum((v - mean) ** 2 for v in vals) / len(vals))
    if std < 1e-4:
        return {'heart_rate_bpm': None, 'hrv_ms': None, 'confidence': 0.0, 'beat_count': 0}

    thresh = mean + std * 0.45
    peaks: list[float] = []
    for i in range(1, len(detrended) - 1):
        t_curr, v_curr = detrended[i]
        if v_curr > thresh and v_curr >= detrended[i - 1][1] and v_curr > detrended[i + 1][1]:
            if not peaks or (t_curr - peaks[-1]) >= 300.0:
                peaks.append(t_curr)

    ibis = [peaks[i] - peaks[i - 1] for i in range(1, len(peaks)) if 300.0 <= (peaks[i] - peaks[i - 1]) <= 1500.0]
    if len(ibis) < 2:
        return {'heart_rate_bpm': None, 'hrv_ms': None, 'confidence': 0.15, 'beat_count': len(peaks)}

    ibis_sorted = sorted(ibis)
    median_ibi = ibis_sorted[len(ibis_sorted) // 2]
    bpm = round(60000.0 / median_ibi)

    diffs = [ibis[i] - ibis[i - 1] for i in range(1, len(ibis)) if abs(ibis[i] - ibis[i - 1]) < 300.0]
    hrv = round(math.sqrt(sum(d * d for d in diffs) / len(diffs)), 1) if diffs else None

    valid_ratio = len(ibis) / max(1, len(peaks) - 1)
    dur_factor = min(1.0, duration_ms / 12000.0)
    confidence = round(valid_ratio * dur_factor, 2)

    return {'heart_rate_bpm': bpm, 'hrv_ms': hrv, 'confidence': confidence, 'beat_count': len(peaks)}


def analyze_ppg_video_bytes(file_bytes: bytes, suffix: str = '.mp4') -> dict[str, Any]:
    """Decode uploaded 15s finger+flash video with OpenCV (if available) and extract PPG vitals."""
    try:
        import cv2  # type: ignore
    except ImportError:
        return {
            'cv2_available': False,
            'finger_detected': False,
            'heart_rate_bpm': None,
            'hrv_ms': None,
            'confidence': 0.0,
            'estimated_bp_systolic': None,
            'estimated_bp_diastolic': None,
            'bp_is_estimated': True,
            'note': 'OpenCV (opencv-python-headless) is not installed on the backend server. Install it in backend venv to extract PPG from video frames.',
        }

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(file_bytes)
            tmp_path = tmp.name

        cap = cv2.VideoCapture(tmp_path)
        if not cap.isOpened():
            return {
                'cv2_available': True,
                'finger_detected': False,
                'heart_rate_bpm': None,
                'hrv_ms': None,
                'confidence': 0.0,
                'estimated_bp_systolic': None,
                'estimated_bp_diastolic': None,
                'bp_is_estimated': True,
                'note': 'Could not decode uploaded video file.',
            }

        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        if fps <= 0 or fps > 120:
            fps = 30.0

        samples: list[tuple[float, float]] = []
        red_dominance_frames = 0
        total_frames = 0

        while True:
            ok, frame = cap.read()
            if not ok:
                break
            total_frames += 1
            # BGR in OpenCV
            b_mean = float(frame[:, :, 0].mean())
            g_mean = float(frame[:, :, 1].mean())
            r_mean = float(frame[:, :, 2].mean())

            # Finger over camera + flash produces strong red channel dominance
            if r_mean > 110.0 and r_mean > (g_mean * 1.35) and r_mean > (b_mean * 1.35):
                red_dominance_frames += 1

            t_ms = (total_frames - 1) * (1000.0 / fps)
            samples.append((t_ms, r_mean))

        cap.release()

        finger_ratio = red_dominance_frames / max(1, total_frames)
        finger_detected = total_frames > 30 and finger_ratio >= 0.55

        if not finger_detected:
            return {
                'cv2_available': True,
                'finger_detected': False,
                'heart_rate_bpm': None,
                'hrv_ms': None,
                'confidence': 0.0,
                'estimated_bp_systolic': None,
                'estimated_bp_diastolic': None,
                'bp_is_estimated': True,
                'note': 'Finger was not clearly detected over the back camera & flash. Cover both lens and flash completely and hold steady for 15 seconds.',
            }

        ppg = _analyze_red_series(samples)
        bpm = ppg['heart_rate_bpm']
        hrv = ppg['hrv_ms']

        # Indicative PPG trend estimate (non-diagnostic; cuff BP recommended for clinical decisions)
        est_sys = None
        est_dia = None
        if bpm is not None:
            hrv_adj = ((40.0 - hrv) * 0.18) if hrv is not None else 0.0
            est_sys = max(90, min(175, round(108 + (bpm - 70) * 0.35 + hrv_adj)))
            est_dia = max(58, min(110, round(70 + (bpm - 70) * 0.2 + hrv_adj * 0.5)))

        return {
            'cv2_available': True,
            'finger_detected': True,
            'heart_rate_bpm': bpm,
            'hrv_ms': hrv,
            'confidence': ppg['confidence'],
            'beat_count': ppg['beat_count'],
            'estimated_bp_systolic': est_sys,
            'estimated_bp_diastolic': est_dia,
            'bp_is_estimated': True,
            'note': 'PPG video analyzed. BP values are indicative PPG estimates; confirm with a BP cuff when available.',
        }
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
