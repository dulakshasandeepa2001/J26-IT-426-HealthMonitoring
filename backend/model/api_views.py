import os
import json
import tempfile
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

def get_whisper_model():
    global _CACHED_WHISPER_MODEL
    if _CACHED_WHISPER_MODEL is None:
        import whisper
        print("[Whisper ASR] Loading Whisper 'base' model into memory (one-time initialization)...")
        _CACHED_WHISPER_MODEL = whisper.load_model("base")
        print("[Whisper ASR] Model loaded and ready for transcription!")
    return _CACHED_WHISPER_MODEL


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

        # 1. Audio File එකක් එවා ඇත්නම් (Multipart Form-Data)
        if 'audio' in request.FILES:
            audio_file = request.FILES['audio']
            patient_id = request.POST.get('patient_id', 12)
            doctor_id = request.POST.get('doctor_id', 2)
            patient_location = request.POST.get('location', request.POST.get('patient_location', None))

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

            try:
                print(f"[Whisper ASR] Starting transcription on: {tmp_path} (size={os.path.getsize(tmp_path)} bytes)", flush=True)
                asr_model = get_whisper_model()
                
                # Language configuration (default to Sinhala 'si' or bilingual medical context)
                req_lang = request.POST.get('language', 'si').strip().lower()
                
                transcribe_kwargs = {
                    "fp16": False,
                    "condition_on_previous_text": False,  # Prevents hallucination/repetition loops
                    "compression_ratio_threshold": 2.2,   # Discards repetitive text patterns
                    "no_speech_threshold": 0.6,
                    "logprob_threshold": -1.0,
                    "temperature": 0.0,
                }
                if req_lang and req_lang not in ['auto', 'none', 'any']:
                    transcribe_kwargs["language"] = req_lang

                result = asr_model.transcribe(tmp_path, **transcribe_kwargs)
                transcript_text = result.get("text", "").strip()
                print(f"[Whisper ASR] Transcription result (lang={req_lang}): \"{transcript_text}\"", flush=True)

                # Fallback: If forced Sinhala returned empty text, retry with auto-detect
                if not transcript_text and req_lang and req_lang not in ['auto', 'none', 'any']:
                    print("[Whisper ASR] First pass returned empty; retrying with relaxed auto language detection...", flush=True)
                    fallback_result = asr_model.transcribe(
                        tmp_path,
                        fp16=False,
                        no_speech_threshold=0.85,
                        logprob_threshold=None,
                        temperature=(0.0, 0.2)
                    )
                    transcript_text = fallback_result.get("text", "").strip()
                    print(f"[Whisper ASR] Fallback transcription result: \"{transcript_text}\"", flush=True)

            except ImportError:
                return JsonResponse({
                    "status": "error",
                    "message": "Whisper is not installed. Please run: pip install openai-whisper"
                }, status=500)
            except Exception as e:
                err_str = str(e)
                print(f"[Whisper ASR Error] {err_str}", flush=True)
                return JsonResponse({
                    "status": "error",
                    "message": f"Whisper failed: {err_str}. Tip: run 'pip install imageio-ffmpeg' for audio decoding."
                }, status=500)
            finally:
                if os.path.exists(tmp_path):
                    try:
                        os.remove(tmp_path)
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

        # Show only the supported conditions; the 41-disease result is kept under
        # payload["other_conditions"] (hidden), and the model itself is unchanged.
        if isinstance(analysis_result, dict) and isinstance(analysis_result.get("payload"), dict):
            from clinical_formulary.voice_scope import apply_condition_scope
            analysis_result["payload"] = apply_condition_scope(analysis_result["payload"])

        return JsonResponse(analysis_result, status=200)

    except Exception as e:
        return JsonResponse({"status": "error", "message": str(e)}, status=500)


@csrf_exempt
def rank_medicines_api(request):
    """
    GET / POST Endpoint: /api/consultation/rank-medicines/
    BNF 70 Clinical Knowledge RAG Engine මත පදනම්ව ඖෂධ Recommendation & Ranking ලබා දෙයි.
    """
    # The BNF/RAG engine is no longer used here: its explanations were fixed
    # text and its BNF citations pointed at wrongly extracted monographs.
    from .medicine_ranker import rank_medicines_for_patient

    def parse_age(value):
        # A missing or invalid age stays unknown; never substitute a default age.
        try:
            age_value = int(value)
        except (TypeError, ValueError):
            return None
        return age_value if 0 <= age_value <= 130 else None

    def split_list(value):
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
        return [item.strip() for item in str(value or "").split(",") if item.strip()]

    try:
        if request.method == "POST":
            try:
                body = json.loads(request.body.decode("utf-8")) if request.body else {}
            except Exception:
                body = {}
            params = body
        else:
            params = request.GET

        condition = str(params.get("condition") or "").strip()
        if not condition:
            return JsonResponse({"status": "error", "message": "A confirmed condition is required."}, status=400)

        result = rank_medicines_for_patient(
            condition=condition,
            age=parse_age(params.get("age")),
            severity=params.get("severity") or "moderate",
            allergies=split_list(params.get("allergies")),
            red_flags=split_list(params.get("red_flags")),
        )
        return JsonResponse(result, status=200)
    except Exception as e:
        return JsonResponse({"status": "error", "message": str(e)}, status=500)


@csrf_exempt
def rag_recommend_medicines_api(request):
    """
    POST /api/consultation/rag-recommend/
    Kept for existing callers; uses the same pilot ranker as rank-medicines.
    """
    return rank_medicines_api(request)
