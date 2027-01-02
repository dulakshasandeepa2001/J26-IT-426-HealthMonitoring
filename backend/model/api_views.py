import os
import json
import subprocess
import threading
import tempfile
import wave
import numpy as np
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from .predict_voice import analyze_patient_consultation


# Auto-configure FFmpeg for Windows from imageio_ffmpeg
try:
    import shutil
    import imageio_ffmpeg
    src_ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    ffmpeg_dir = os.path.dirname(src_ffmpeg)
    target_ffmpeg = os.path.join(ffmpeg_dir, "ffmpeg.exe")
    if not os.path.exists(target_ffmpeg):
        shutil.copyfile(src_ffmpeg, target_ffmpeg)
    os.environ["PATH"] = ffmpeg_dir + os.pathsep + os.environ.get("PATH", "")
    print(f"[Whisper] FFmpeg successfully configured at: {target_ffmpeg}")
except Exception as e:
    print(f"[Whisper FFmpeg Warning] Could not configure ffmpeg: {e}")

# Global cached Whisper model instance (loads once into memory)
_CACHED_WHISPER_MODEL = None
_WHISPER_LOCK = threading.Lock()  # Whisper model is not thread-safe; serialize transcriptions

def get_whisper_model():
    global _CACHED_WHISPER_MODEL
    if _CACHED_WHISPER_MODEL is None:
        with _WHISPER_LOCK:
            if _CACHED_WHISPER_MODEL is None:
                import whisper
                print("[Whisper ASR] Loading Whisper 'base' model into memory (one-time initialization)...")
                _CACHED_WHISPER_MODEL = whisper.load_model("base")
                print("[Whisper ASR] Model loaded and ready for transcription!")
    return _CACHED_WHISPER_MODEL


def _convert_and_prepare_wav(src_path):
    """Convert uploaded audio to 16kHz mono PCM WAV, detect silence, and normalize quiet mics."""
    import imageio_ffmpeg
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    wav_path = src_path + ".16k.wav"
    subprocess.run(
        [
            ffmpeg_exe, "-y", "-i", src_path,
            "-ac", "1", "-ar", "16000",
            "-sample_fmt", "s16", "-f", "wav", wav_path,
        ],
        check=True,
        capture_output=True,
        timeout=15,
    )

    with wave.open(wav_path, "rb") as wf:
        sample_rate = wf.getframerate()
        n_frames = wf.getnframes()
        raw = wf.readframes(n_frames)

    duration_sec = n_frames / float(sample_rate) if sample_rate else 0.0
    if not raw or n_frames == 0:
        print(f"[Voice ASR] Audio stats: duration={duration_sec:.2f}s, peak=0.0000, rms=0.0000", flush=True)
        return wav_path, True, 0.0, 0.0

    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
    peak = float(np.max(np.abs(samples))) / 32768.0
    rms = float(np.sqrt(np.mean((samples / 32768.0) ** 2)))
    print(f"[Voice ASR] Audio stats: duration={duration_sec:.2f}s, peak={peak:.4f}, rms={rms:.4f}", flush=True)

    if duration_sec < 0.35 or (peak < 0.0035 and rms < 0.0008):
        return wav_path, True, peak, rms

    if 0.0035 <= peak < 0.35:
        gain = min(25.0, 0.70 / peak)
        boosted = np.clip(samples * gain, -32767, 32767).astype(np.int16)
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sample_rate)
            wf.writeframes(boosted.tobytes())
        print(f"[Voice ASR] Applied auto-gain normalization (x{gain:.2f})", flush=True)

    return wav_path, False, peak, rms


def _transcribe_with_google_sr(wav_path, req_lang):
    """Tier 1 ASR: Google Web Speech API for fast native Sinhala Unicode and English."""
    try:
        import speech_recognition as sr
    except ImportError:
        return ""

    if req_lang == "en":
        lang_order = ["en-US", "si-LK"]
    else:
        lang_order = ["si-LK", "en-US"]

    recognizer = sr.Recognizer()
    try:
        with sr.AudioFile(wav_path) as source:
            audio_data = recognizer.record(source)
    except Exception as exc:
        print(f"[Google Speech ASR Warning] Could not read WAV audio: {exc}", flush=True)
        return ""

    for lang_code in lang_order:
        try:
            text = (recognizer.recognize_google(audio_data, language=lang_code) or "").strip()
            if text and not _is_garbage_transcript(text):
                print(f"[Google Speech ASR] Transcription (lang={lang_code}): \"{text}\"", flush=True)
                return text
        except sr.UnknownValueError:
            continue
        except (sr.RequestError, Exception) as exc:
            print(f"[Google Speech ASR Warning] {lang_code} failed: {exc}", flush=True)
            return ""
    return ""


def _is_garbage_transcript(text):
    """Detect Whisper hallucinations on silent/noisy audio (e.g. '1.0.1.1.1.1.1...')."""
    import re
    if not text:
        return True
    letters = re.findall(r'[^\W\d_]', text, flags=re.UNICODE)
    if not letters:
        return True  # only digits / punctuation
    compact = re.sub(r'\s+', '', text)
    if len(compact) >= 20 and len(set(compact)) <= max(4, len(compact) // 12):
        return True  # one or two characters repeated over and over
    return False


@csrf_exempt
def analyze_voice_consultation_api(request):
    """
    POST Endpoint: /api/consultation/analyze-voice/
    රෝගියා කියන විස්තරය (Text හෝ Audio) ලබාගෙන රෝග ලක්ෂණ සහ ලෙඩේ Predict කර
    රන්සරගේ Component 2 වෙත යවන JSON Payload එක ලබා දෙයි.
    """
    if request.method != "POST":
        return JsonResponse({"status": "error", "message": "Only POST requests are allowed."}, status=405)

    try:
        transcript_text = ""
        patient_id = 12
        doctor_id = 2

        patient_location = None
        transcribe_only = False

        # 1. Audio File එකක් එවා ඇත්නම් (Multipart Form-Data)
        if 'audio' in request.FILES:
            audio_file = request.FILES['audio']
            patient_id = request.POST.get('patient_id', 12)
            doctor_id = request.POST.get('doctor_id', 2)
            patient_location = request.POST.get('location', request.POST.get('patient_location', None))
            transcribe_only = str(request.POST.get('transcribe_only', '')).lower() in ('1', 'true', 'yes')
            file_ext = os.path.splitext(getattr(audio_file, 'name', 'audio.webm'))[1] or ".webm"
            print(f"[Whisper ASR] Received audio file: {audio_file.name} ({audio_file.size} bytes)", flush=True)

            manual_vitals_raw = request.POST.get('vitals', '{}')
            try:
                manual_vitals = json.loads(manual_vitals_raw) if isinstance(manual_vitals_raw, str) else manual_vitals_raw
            except Exception:
                manual_vitals = {}

            with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as tmp:
                for chunk in audio_file.chunks():
                    tmp.write(chunk)
                tmp_path = tmp.name

            wav_path = None
            try:
                # Language configuration (default to Sinhala 'si' or bilingual medical context)
                req_lang = request.POST.get('language', 'si').strip().lower()
                wav_path, is_silent, peak, rms = _convert_and_prepare_wav(tmp_path)

                if is_silent:
                    print(f"[Voice ASR] Silent or too-short audio detected (peak={peak:.4f}, rms={rms:.4f}).", flush=True)
                    if transcribe_only:
                        return JsonResponse({"status": "success", "transcript": "", "silent": True}, status=200)
                    return JsonResponse({
                        "status": "warning",
                        "message": f"Microphone audio was silent or muted (peak={peak:.4f}). Please check your microphone input and speak clearly.",
                        "payload": {
                            "transcript_summary": "No speech detected in recording.",
                            "extracted_symptoms": [],
                            "primary_diagnosis": {
                                "condition_code": "NO_SPEECH_DETECTED",
                                "condition_label": "No Speech Detected",
                                "confidence": 0.0,
                                "severity_level": "None",
                                "total_severity_score": 0,
                                "clinical_description": f"The microphone audio was silent or too brief (peak={peak:.4f}). Please check your microphone input and speak clearly."
                            },
                            "differential_diagnoses": [],
                            "recommended_precautions": ["Check that the correct microphone is selected and not muted", "Speak clearly into the microphone"],
                            "extracted_clinical_notes": {
                                "chief_complaint": "No speech detected",
                                "patient_reported_allergies": []
                            }
                        }
                    }, status=200)

                # Tier 1: Google Speech Recognition (fast ~1s, native Sinhala Unicode & English)
                transcript_text = _transcribe_with_google_sr(wav_path, req_lang)

                # Tier 2: Offline Whisper fallback (single pass, non-blocking for live partials)
                if not transcript_text:
                    if transcribe_only and _WHISPER_LOCK.locked():
                        print("[Whisper ASR] Skipping live partial while Whisper lock is busy.", flush=True)
                        return JsonResponse({"status": "success", "transcript": ""}, status=200)

                    print(f"[Whisper ASR] Falling back to Whisper on: {wav_path}", flush=True)
                    asr_model = get_whisper_model()
                    transcribe_kwargs = {
                        "fp16": False,
                        "condition_on_previous_text": False,  # Prevents hallucination/repetition loops
                        "compression_ratio_threshold": 1.8,   # Discards repetitive text patterns
                        "no_speech_threshold": 0.6,
                        "logprob_threshold": -1.0,
                        "temperature": 0.0,
                    }
                    if req_lang == "en":
                        transcribe_kwargs["language"] = "en"

                    with _WHISPER_LOCK:
                        result = asr_model.transcribe(wav_path, **transcribe_kwargs)
                    transcript_text = result.get("text", "").strip()
                    print(f"[Whisper ASR] Transcription result (lang={req_lang}): \"{transcript_text}\"", flush=True)
                    if _is_garbage_transcript(transcript_text):
                        print("[Whisper ASR] Discarding hallucinated/garbage transcript.", flush=True)
                        transcript_text = ""

            except ImportError:
                # Cloud / low-RAM environments (e.g. Render Free 512MB) rely on Tier 1 Google Speech Recognition
                # instead of PyTorch + Whisper; return a clean empty transcript rather than HTTP 500.
                print("[Voice ASR] Offline Whisper not installed; continuing with Tier 1 ASR result.", flush=True)
                transcript_text = ""
            except Exception as e:
                err_str = str(e)
                print(f"[Whisper ASR Error] {err_str}", flush=True)
                return JsonResponse({
                    "status": "error",
                    "message": f"Whisper failed: {err_str}. Tip: run 'pip install imageio-ffmpeg' for audio decoding."
                }, status=500)
            finally:
                for p in (tmp_path, wav_path):
                    if p and os.path.exists(p):
                        try:
                            os.remove(p)
                        except Exception:
                            pass

        # 2. කෙලින්ම Text / JSON එවා ඇත්නම්
        else:
            body = json.loads(request.body.decode('utf-8'))
            transcript_text = body.get("transcript", "").strip()
            patient_id = body.get("patient_id", 12)
            doctor_id = body.get("doctor_id", 2)
            patient_location = body.get("location", body.get("patient_location", None))
            manual_vitals = body.get("vitals", {})

        if transcribe_only:
            # Lightweight live-transcript mode (no diagnosis) used while the doctor is still recording
            return JsonResponse({"status": "success", "transcript": transcript_text}, status=200)

        if not transcript_text:
            return JsonResponse({
                "status": "warning",
                "message": "No clear speech detected in audio recording. Please speak clearly into the microphone.",
                "payload": {
                    "transcript_summary": "No speech detected in recording.",
                    "extracted_symptoms": [],
                    "primary_diagnosis": {
                        "condition_code": "NO_SPEECH_DETECTED",
                        "condition_label": "No Speech Detected",
                        "confidence": 0.0,
                        "severity_level": "None",
                        "total_severity_score": 0,
                        "clinical_description": "The audio recording was silent or too brief. Please speak clearly into the microphone."
                    },
                    "differential_diagnoses": [],
                    "recommended_precautions": ["Ensure microphone is active and not muted", "Speak clearly into the microphone"],
                    "extracted_clinical_notes": {
                        "chief_complaint": "No speech detected",
                        "patient_reported_allergies": []
                    }
                }
            }, status=200)

        # AI Model එකෙන් රෝග ලක්ෂණ වෙන් කර JSON Payload එක සෑදීම
        analysis_result = analyze_patient_consultation(
            transcript_text=transcript_text,
            patient_id=patient_id,
            doctor_id=doctor_id,
            patient_location=patient_location,
            manual_vitals=manual_vitals
        )

        return JsonResponse(analysis_result, status=200)

    except Exception as e:
        return JsonResponse({"status": "error", "message": str(e)}, status=500)


@csrf_exempt
def rank_medicines_api(request):
    """
    GET / POST Endpoint: /api/consultation/rank-medicines/
    BNF 70 Clinical Knowledge RAG Engine මත පදනම්ව ඖෂධ Recommendation & Ranking ලබා දෙයි.
    """
    try:
        from clinical_rag.rag_engine import run_clinical_rag_recommendation

        condition = "Influenza"
        age = 30
        severity = "moderate"
        patient_id = None
        allergies = []
        red_flags = []

        if request.method == "POST":
            try:
                body = json.loads(request.body.decode("utf-8")) if request.body else {}
            except Exception:
                body = {}
            condition = body.get("condition", request.POST.get("condition", condition))
            patient_id = body.get("patient_id", request.POST.get("patient_id", None))
            age = int(body.get("age", request.POST.get("age", age)) or 30)
            severity = body.get("severity", request.POST.get("severity", severity))
            allergies = body.get("allergies", [])
            red_flags = body.get("red_flags", [])
        else:
            condition = request.GET.get("condition", condition)
            patient_id = request.GET.get("patient_id", None)
            age = int(request.GET.get("age", age) or 30)
            severity = request.GET.get("severity", severity)
            raw_allergies = request.GET.get("allergies", "")
            if raw_allergies:
                allergies = [a.strip() for a in raw_allergies.split(",") if a.strip()]
            raw_red_flags = request.GET.get("red_flags", "")
            if raw_red_flags:
                red_flags = [r.strip() for r in raw_red_flags.split(",") if r.strip()]

        result = run_clinical_rag_recommendation(
            condition=condition,
            patient_id=patient_id,
            patient_age=age,
            severity=severity,
            allergies=allergies
        )
        return JsonResponse(result, status=200)

    except Exception as e:
        # Fallback to legacy ranker if needed
        try:
            from .medicine_ranker import rank_medicines_for_patient
            result = rank_medicines_for_patient(
                condition=condition,
                age=age,
                severity=severity,
                allergies=allergies,
                red_flags=red_flags
            )
            return JsonResponse(result, status=200)
        except Exception:
            return JsonResponse({"status": "error", "message": str(e)}, status=500)


@csrf_exempt
def rag_recommend_medicines_api(request):
    """
    POST /api/consultation/rag-recommend/
    Full RAG pipeline fusing Voice Symptoms + Labs + Exposure + Family Tree.
    """
    return rank_medicines_api(request)


@csrf_exempt
def ml_record_feedback_api(request):
    """
    POST /api/ml/feedback/
    Record a doctor-confirmed clinical diagnosis so the disease model self-learns over time.
    Payload: {
        "symptoms": ["high_fever", "cough", "headache"],
        "confirmed_disease": "Influenza",
        "patient_id": 12,
        "doctor_id": 2,
        "predicted_disease": "Common Cold",
        "confidence": 0.72,
        "notes": "Doctor confirmed clinical diagnosis",
        "retrain_now": false
    }
    """
    if request.method != "POST":
        return JsonResponse({"status": "error", "message": "Only POST method allowed."}, status=405)
    try:
        from .continual_learning import record_confirmed_case

        body = json.loads(request.body.decode("utf-8")) if request.body else {}
        symptoms = body.get("symptoms") or []
        if isinstance(symptoms, str):
            symptoms = [s.strip() for s in symptoms.split(",") if s.strip()]

        result = record_confirmed_case(
            symptoms=symptoms,
            confirmed_disease=body.get("confirmed_disease") or body.get("disease") or "",
            patient_id=body.get("patient_id"),
            doctor_id=body.get("doctor_id"),
            predicted_disease=body.get("predicted_disease") or "",
            confidence=float(body.get("confidence") or 0.0),
            notes=body.get("notes") or "",
            retrain_now=bool(body.get("retrain_now", False)),
        )
        return JsonResponse(result, status=201)
    except ValueError as ve:
        return JsonResponse({"status": "error", "message": str(ve)}, status=400)
    except Exception as e:
        return JsonResponse({"status": "error", "message": str(e)}, status=500)


@csrf_exempt
def ml_retrain_api(request):
    """
    POST /api/ml/retrain/
    Trigger Champion-vs-Challenger retraining on base dataset + doctor-confirmed cases.
    Optional payload: {"force": false, "min_new_cases": 1}
    """
    if request.method != "POST":
        return JsonResponse({"status": "error", "message": "Only POST method allowed."}, status=405)
    try:
        from .continual_learning import retrain_disease_model

        body = json.loads(request.body.decode("utf-8")) if request.body else {}
        result = retrain_disease_model(
            triggered_by="api_manual",
            force=bool(body.get("force", False)),
            min_new_cases=int(body.get("min_new_cases", 1) or 1),
        )
        return JsonResponse(result, status=200)
    except Exception as e:
        return JsonResponse({"status": "error", "message": str(e)}, status=500)


def ml_learning_status_api(request):
    """
    GET /api/ml/status/
    Return continual learning stats, pending confirmed cases, and retraining history.
    """
    try:
        from .continual_learning import get_learning_status

        return JsonResponse(get_learning_status(), status=200)
    except Exception as e:
        return JsonResponse({"status": "error", "message": str(e)}, status=500)
