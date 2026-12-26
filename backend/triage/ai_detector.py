import json
import os
import urllib.error
import urllib.request
from typing import Any

try:
    from decouple import config as _decouple_config
except ImportError:
    def _decouple_config(key: str, default: str = '') -> str:
        return os.environ.get(key, default)

config = _decouple_config


URGENCY_RANK = {'low': 0, 'moderate': 1, 'high': 2, 'critical': 3}


def _max_urgency(a: str, b: str) -> str:
    return a if URGENCY_RANK.get(a, 0) >= URGENCY_RANK.get(b, 0) else b


def run_clinical_rule_engine(payload: dict[str, Any]) -> dict[str, Any]:
    """Deterministic clinical triage rules based on vitals and reported symptoms."""
    hr = payload.get('heart_rate_bpm')
    hrv = payload.get('hrv_ms')
    temp = payload.get('body_temp_c')
    sys_bp = payload.get('bp_systolic')
    dia_bp = payload.get('bp_diastolic')
    spo2 = payload.get('spo2_percent')
    duration = payload.get('symptom_duration_days') or 1
    symptoms_raw = payload.get('symptoms') or []
    symptoms_lower = {str(s).strip().lower() for s in symptoms_raw}

    red_flags: list[str] = []
    urgency = 'low'
    conditions: list[dict[str, Any]] = []

    if hr is not None:
        if hr >= 130 or hr <= 40:
            red_flags.append(f'Critical Heart Rate ({hr} BPM)')
            urgency = _max_urgency(urgency, 'critical')
        elif hr > 100:
            red_flags.append(f'Tachycardia (HR {hr} BPM)')
            urgency = _max_urgency(urgency, 'moderate')
        elif hr < 55:
            red_flags.append(f'Bradycardia (HR {hr} BPM)')
            urgency = _max_urgency(urgency, 'moderate')

    if hrv is not None and hrv < 20:
        red_flags.append(f'Low HRV ({hrv:.1f} ms - elevated physiological stress)')

    if temp is not None:
        if temp >= 39.5:
            red_flags.append(f'High-Grade Fever ({temp:.1f}°C)')
            urgency = _max_urgency(urgency, 'high')
        elif temp >= 38.0:
            red_flags.append(f'Fever ({temp:.1f}°C)')
            urgency = _max_urgency(urgency, 'moderate')
        elif temp < 35.5:
            red_flags.append(f'Hypothermia ({temp:.1f}°C)')
            urgency = _max_urgency(urgency, 'high')

    if sys_bp is not None and dia_bp is not None:
        if sys_bp >= 180 or dia_bp >= 120:
            red_flags.append(f'Hypertensive Crisis ({sys_bp}/{dia_bp} mmHg)')
            urgency = _max_urgency(urgency, 'critical')
        elif sys_bp >= 140 or dia_bp >= 90:
            red_flags.append(f'Elevated Blood Pressure ({sys_bp}/{dia_bp} mmHg)')
            urgency = _max_urgency(urgency, 'moderate')
        elif sys_bp < 90 or dia_bp < 60:
            red_flags.append(f'Hypotension ({sys_bp}/{dia_bp} mmHg)')
            urgency = _max_urgency(urgency, 'high')

    if spo2 is not None and spo2 < 92:
        red_flags.append(f'Low Oxygen Saturation (SpO2 {spo2}%)')
        urgency = _max_urgency(urgency, 'critical' if spo2 < 88 else 'high')

    has_fever = (temp is not None and temp >= 37.8) or any('fever' in s for s in symptoms_lower)
    has_cough = any('cough' in s for s in symptoms_lower)
    has_breath = any(k in s for s in symptoms_lower for k in ('breath', 'wheez', 'shortness'))
    has_chest_pain = any('chest' in s for s in symptoms_lower)
    has_headache = any(k in s for s in symptoms_lower for k in ('headache', 'body ache', 'joint', 'rash'))
    has_gi = any(k in s for s in symptoms_lower for k in ('nausea', 'vomit', 'diarrh', 'stomach'))

    if has_chest_pain or (has_breath and hr is not None and hr > 105):
        urgency = _max_urgency(urgency, 'critical' if has_chest_pain else 'high')
        if has_chest_pain:
            red_flags.append('Chest pain reported — urgent cardiac/respiratory evaluation needed')
        conditions.append({
            'title': 'Acute Cardiopulmonary / Cardiac Risk',
            'match': 82 if has_chest_pain else 70,
            'description': 'Chest discomfort or dyspnea combined with abnormal heart rate requires immediate clinical ECG & physical exam.',
            'tags': ['Urgent Triage', 'Recommend: ECG & SpO2'],
            'matchType': 'high',
        })

    if has_fever and has_headache:
        conditions.append({
            'title': 'Viral Febrile Illness / Dengue Screen',
            'match': 78 if (temp and temp >= 38.5) else 66,
            'description': f'Fever with headache/body aches over {duration} day(s). Monitor platelet count and hydration.',
            'tags': ['Recommend: FBC / NS1', f'Duration: {duration}d'],
            'matchType': 'high' if (temp and temp >= 38.5) else 'medium',
        })

    if has_cough or has_breath:
        conditions.append({
            'title': 'Acute Respiratory / Bronchial Infection',
            'match': 74 if (has_cough and has_fever) else 60,
            'description': 'Cough or respiratory symptoms detected. Assess lung sounds and oxygen saturation.',
            'tags': ['Respiratory', 'Recommend: Auscultation'],
            'matchType': 'high' if has_breath else 'medium',
        })

    if has_gi:
        conditions.append({
            'title': 'Acute Gastroenteritis / Dehydration Risk',
            'match': 65,
            'description': 'GI symptoms reported. Check hydration status and blood pressure orthostatics.',
            'tags': ['GI Triage', 'Oral Rehydration'],
            'matchType': 'medium',
        })

    if sys_bp is not None and sys_bp >= 140:
        conditions.append({
            'title': 'Hypertension / Elevated BP Episode',
            'match': 76,
            'description': f'Recorded BP {sys_bp}/{dia_bp or "--"} mmHg exceeds normal resting threshold.',
            'tags': ['BP Monitoring', 'Cardiovascular'],
            'matchType': 'high' if sys_bp >= 160 else 'medium',
        })

    if not conditions:
        conditions.append({
            'title': 'General Outpatient Assessment',
            'match': 55,
            'description': 'No critical vital sign abnormalities detected. Proceed with standard clinical consultation.',
            'tags': ['Routine Review'],
            'matchType': 'low',
        })

    # Incorporate privacy-preserving proximity exposure alerts from exposure_ml
    exposure_alerts = payload.get('exposure_alerts') or []
    for alert in exposure_alerts:
        msg = alert.get('message')
        disease_label = str(alert.get('disease_code') or 'infectious illness').replace('_', ' ').title()
        score_pct = round(float(alert.get('model_score') or 0.5) * 100)
        if msg:
            red_flags.insert(0, msg)
        urgency = _max_urgency(urgency, 'high' if score_pct >= 65 else 'moderate')
        conditions.insert(
            0,
            {
                'title': f'Exposure-Linked Risk: {disease_label}',
                'match': max(65, min(95, score_pct)),
                'description': msg or f'Recent proximity overlap with a confirmed {disease_label} case.',
                'tags': ['Contact Tracing Alert', f'Duration: ~{alert.get("exposure_duration_minutes", 0)}m'],
                'matchType': 'high' if score_pct >= 65 else 'medium',
            },
        )

    summary_parts = []
    if hr is not None:
        summary_parts.append(f'HR {hr} BPM')
    if temp is not None:
        summary_parts.append(f'Temp {temp:.1f}°C')
    if sys_bp is not None and dia_bp is not None:
        summary_parts.append(f'BP {sys_bp}/{dia_bp} mmHg')
    vitals_str = ', '.join(summary_parts) if summary_parts else 'No numeric vitals'
    symptoms_str = ', '.join(symptoms_raw) if symptoms_raw else 'None listed'

    ai_summary = (
        f"Triage Level: {urgency.upper()}. Vitals: {vitals_str}. "
        f"Symptoms ({duration}d): {symptoms_str}. "
        f"Top match: {conditions[0]['title']} ({conditions[0]['match']}%)."
    )

    return {
        'urgency_level': urgency,
        'red_flags': red_flags,
        'detected_conditions': conditions,
        'ai_summary': ai_summary,
        'ai_provider': 'rule_engine',
    }


def _call_gemini_triage(payload: dict[str, Any], baseline: dict[str, Any]) -> dict[str, Any] | None:
    api_key = config('GEMINI_API_KEY', default='')
    if not api_key:
        return None

    model = config('GEMINI_MODEL', default='gemini-2.5-flash')
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}'
    prompt = (
        'You are a clinical triage decision-support assistant helping a doctor review a patient intake.\n'
        'Given the patient vitals and symptoms below, return STRICT JSON ONLY (no markdown) with keys:\n'
        '{"urgency_level": "low|moderate|high|critical", '
        '"ai_summary": "concise 2-sentence clinical summary for the doctor", '
        '"detected_conditions": [{"title": str, "match": int(0-100), "description": str, "tags": [str], "matchType": "high|medium|low"}]}\n\n'
        f'Patient Input: {json.dumps(payload)}\n'
        f'Rule Engine Baseline: {json.dumps(baseline)}'
    )
    body = json.dumps({
        'contents': [{'parts': [{'text': prompt}]}],
        'generationConfig': {'temperature': 0.2, 'responseMimeType': 'application/json'},
    }).encode('utf-8')
    req = urllib.request.Request(url, data=body, headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = json.loads(resp.read().decode('utf-8'))
        text = raw['candidates'][0]['content']['parts'][0]['text']
        parsed = json.loads(text)
        if not isinstance(parsed.get('detected_conditions'), list) or not parsed['detected_conditions']:
            return None
        return {
            'urgency_level': _max_urgency(baseline['urgency_level'], str(parsed.get('urgency_level', baseline['urgency_level'])).lower()),
            'red_flags': baseline['red_flags'],
            'detected_conditions': parsed['detected_conditions'][:4],
            'ai_summary': str(parsed.get('ai_summary') or baseline['ai_summary']),
            'ai_provider': 'gemini',
        }
    except (urllib.error.URLError, KeyError, IndexError, json.JSONDecodeError, TimeoutError):
        return None


def _call_openai_triage(payload: dict[str, Any], baseline: dict[str, Any]) -> dict[str, Any] | None:
    api_key = config('OPENAI_API_KEY', default='')
    if not api_key:
        return None

    model = config('OPENAI_MODEL', default='gpt-4o-mini')
    url = 'https://api.openai.com/v1/chat/completions'
    prompt = (
        'You are a clinical triage decision-support assistant for a doctor. '
        'Return strict JSON with keys: urgency_level (low|moderate|high|critical), '
        'ai_summary (2 sentences), detected_conditions (array of {title, match, description, tags, matchType}).\n'
        f'Patient Input: {json.dumps(payload)}\n'
        f'Rule Engine Baseline: {json.dumps(baseline)}'
    )
    body = json.dumps({
        'model': model,
        'temperature': 0.2,
        'response_format': {'type': 'json_object'},
        'messages': [{'role': 'user', 'content': prompt}],
    }).encode('utf-8')
    req = urllib.request.Request(
        url,
        data=body,
        headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {api_key}'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = json.loads(resp.read().decode('utf-8'))
        text = raw['choices'][0]['message']['content']
        parsed = json.loads(text)
        if not isinstance(parsed.get('detected_conditions'), list) or not parsed['detected_conditions']:
            return None
        return {
            'urgency_level': _max_urgency(baseline['urgency_level'], str(parsed.get('urgency_level', baseline['urgency_level'])).lower()),
            'red_flags': baseline['red_flags'],
            'detected_conditions': parsed['detected_conditions'][:4],
            'ai_summary': str(parsed.get('ai_summary') or baseline['ai_summary']),
            'ai_provider': 'openai',
        }
    except (urllib.error.URLError, KeyError, IndexError, json.JSONDecodeError, TimeoutError):
        return None


def analyze_patient_vitals(payload: dict[str, Any]) -> dict[str, Any]:
    """Run deterministic clinical rules first, then optionally enrich with Gemini or OpenAI."""
    baseline = run_clinical_rule_engine(payload)
    llm_result = _call_gemini_triage(payload, baseline) or _call_openai_triage(payload, baseline)
    return llm_result or baseline
