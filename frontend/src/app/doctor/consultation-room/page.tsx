"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  User, Mic, MicOff, Plus, Trash2, CheckCircle2, Clock, AlertCircle, Pill, Activity, Users, Sparkles,
  ChevronRight, HeartPulse, History, Calendar, Search, ShieldAlert, ArrowRight, RefreshCw,
  X, Power, Radio, Upload,
} from "lucide-react";
import { apiRequest, apiBaseUrl, getSession } from "@/lib/api";
import { openConsultationFromAppointment } from "@/features/prescription-intelligence/prescriptionApi";
import { confirmAction } from "@/components/ui/ConfirmDialog";

interface Task {
  task_id: number;
  doctor_id: string;
  task_date: string;
  task_title: string;
  task_description: string;
  task_type: string;
  start_time: string;
  end_time: string;
  priority: string;
  is_completed?: boolean;
}

/** A patient the doctor prescribed for in the current clinic session (/api/prescription/session-prescriptions/). */
interface SessionPrescription {
  id: string;
  token: string | null;
  issued_at: string;
  diagnosis: string;
  medicines: { name: string; dosage: string; frequency: string; duration: string }[];
  patient: { name: string; age_years: number | null; gender: string };
}
interface ClinicSession { active: boolean; ends_at: string | null; items: SessionPrescription[] }

interface Patient {
  id: string;
  appointmentId?: number;
  token: string;
  name: string;
  age: number | null;
  gender: string;
  bloodGroup: string;
  allergies: string[];
  location?: string;
  complaint: string;
  labHistory: string[];
  time: string;
  status?: string;
  phone?: string;
}

// One row of /api/doctor/queue/ (accounts.views.get_doctor_queue).
interface QueueApiItem {
  id: number;
  patient_id?: number;
  token_label?: string;
  token_number: number;
  patient_name?: string;
  patient_age?: number | null;
  patient_phone?: string;
  reason?: string;
  created_at?: string;
  status?: string;
}

// Response of /api/consultation/analyze-voice/ (only the fields this page reads).
interface VoiceDiagnosis {
  condition_code: string;
  condition_label: string;
  confidence?: number;
  icd_10_code?: string | null;
  severity_level?: string;
  /** Findings heard in the consultation that support this condition (supported-condition scope). */
  evidence?: string[];
  clinical_description?: string;
}

/** Bring the analysis result into view once it has rendered (it sits below the transcript). */
function scrollToVoiceResult() {
  window.setTimeout(() => document.getElementById("voice-analysis-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
}
interface VoiceAnalysis {
  primary_diagnosis?: VoiceDiagnosis;
  differential_diagnoses?: VoiceDiagnosis[];
  extracted_symptoms?: { symptom_label: string; severity?: string; duration?: string }[];
  negated_symptoms_excluded?: string[];
  doctor_questions?: string[];
  clinical_dialogue_turns?: { speaker: string; text: string }[];
  extracted_clinical_notes?: { patient_reported_allergies?: string[] };
  recommended_precautions?: string[];
  // Results are limited to the supported conditions (backend clinical_formulary/voice_scope.py).
  condition_scope?: {
    findings: string[];
    outside_scope_alert: { message: string; serious: boolean } | null;
    note: string;
  };
}

// Minimal Web Speech API shape (not in TypeScript's DOM types).
interface SpeechRecognitionResultEvent {
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}
interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: unknown) => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

const NOT_RECORDED = "Not recorded";

function ageText(age: number | null) {
  return age == null ? "Age not recorded" : `${age} Yrs`;
}

export default function ConsultationRoom() {
  const router = useRouter();

  // Doctor session state
  const [doctorName, setDoctorName] = useState("Doctor");

  // Patient Queue & Active Patient State
  const [queue, setQueue] = useState<Patient[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [currentPatientIndex, setCurrentPatientIndex] = useState(0);
  const [queueStats, setQueueStats] = useState<{
    total: number;
    waiting: number;
    serving: number;
    completed: number;
    now_serving_token: string | null;
  }>({ total: 0, waiting: 0, serving: 0, completed: 0, now_serving_token: null });
  const [updatingQueueStatus, setUpdatingQueueStatus] = useState(false);
  const currentPatient = queue[currentPatientIndex] || null;

  // Prescription History: patients prescribed for in this clinic session (cleared when it ends).
  const [historySearch, setHistorySearch] = useState("");
  const [session, setSession] = useState<ClinicSession>({ active: false, ends_at: null, items: [] });
  const [openRxId, setOpenRxId] = useState<string | null>(null);
  const loadSession = () => {
    apiRequest("/api/prescription/session-prescriptions/")
      .then((data: ClinicSession) => setSession(data))
      .catch(() => {});
  };

  // AI Voice Consultation & OpenAI Whisper ASR State
  const [isListening, setIsListening] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isWhisperTranscribing, setIsWhisperTranscribing] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const recordingTimerRef = React.useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const speechRecognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const capturedLiveTextRef = React.useRef<string>("");
  const [consultationLanguage, setConsultationLanguage] = useState<"si" | "en" | "auto">("si");

  // Only what comes from the recorded or uploaded consultation audio; never a default text.
  const [transcript, setTranscript] = useState("");
  const [aiAnalysis, setAiAnalysis] = useState<VoiceAnalysis | null>(null);
  const [selectedCondition, setSelectedCondition] = useState<VoiceDiagnosis | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(false);
  // The error belongs to the patient it was raised for, so it disappears when another patient is opened.
  const [handoffErrorState, setHandoffErrorState] = useState<{ appointmentId?: number; message: string }>({ message: "" });
  const handoffError = handoffErrorState.appointmentId === currentPatient?.appointmentId ? handoffErrorState.message : "";
  const setHandoffError = (message: string) => setHandoffErrorState({ appointmentId: currentPatient?.appointmentId, message });

  // Send the live-queue patient and this voice analysis to the Prescription Workspace.
  const proceedToPrescriptionWorkspace = async (diagnosis: unknown) => {
    if (handoffBusy) return;
    setHandoffError("");
    if (!currentPatient?.appointmentId) {
      setHandoffError("Select a patient from your live consultation queue first.");
      return;
    }
    setHandoffBusy(true);
    try {
      const result = await openConsultationFromAppointment({
        appointment_id: currentPatient.appointmentId,
        analysis: aiAnalysis,
        selected_condition: diagnosis,
        language: consultationLanguage === "auto" ? "en" : consultationLanguage,
        // Every "Accept & Proceed" starts a new prescription from Step 1 with this analysis.
        start_new: true,
      });
      // Carry the doctor's selected diagnosis too: a saved analysis is never replaced, so a later
      // re-selection on this dashboard must still reach Step 3.
      const params = new URLSearchParams({ consultation: result.consultation.id });
      const chosen = (diagnosis ?? {}) as { condition_code?: unknown; condition_label?: unknown };
      if (typeof chosen.condition_code === "string") params.set("dx", chosen.condition_code);
      if (typeof chosen.condition_label === "string") params.set("dxl", chosen.condition_label);
      router.push(`/doctor/prescription-workspace?${params.toString()}`);
    } catch (err: unknown) {
      setHandoffError(err instanceof Error ? err.message : "Could not open the Prescription Workspace for this patient.");
      setHandoffBusy(false);
    }
  };

  // Doctor Physical Examination & Clinical Vitals Desk (Heart Rate, BP, Temp, SpO2, Auscultation)
  const [doctorVitals, setDoctorVitals] = useState({
    heart_rate: "",
    blood_pressure: "",
    temperature: "",
    spo2: "",
    respiratory_rate: "",
    stethoscope_auscultation: "Normal Vesicular (Clear)",
  });

  // Sidebar tab switcher: Queue vs Tasks
  const [sidebarTab, setSidebarTab] = useState<"queue" | "tasks">("queue");

  // Doctor Tasks state (get_tasks)
  // Empty until the logged-in session is read, so no request is sent for another doctor.
  const [doctorId, setDoctorId] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState("");
  const [selectedTaskDate, setSelectedTaskDate] = useState(() => {
    const today = new Date();
    const offset = today.getTimezoneOffset();
    const localToday = new Date(today.getTime() - (offset * 60 * 1000));
    return localToday.toISOString().split("T")[0];
  });

  // New task modal/form state
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskType, setNewTaskType] = useState("consultation");
  const [newTaskStartTime, setNewTaskStartTime] = useState("09:00");
  const [newTaskEndTime, setNewTaskEndTime] = useState("10:00");
  const [newTaskPriority, setNewTaskPriority] = useState("medium");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [creatingTask, setCreatingTask] = useState(false);

  // Live Availability State (Instant 1-Click Availability without needing tasks/schedules)
  const [isAvailable, setIsAvailable] = useState(false);
  const [availableUntilTime, setAvailableUntilTime] = useState("13:00");
  const [availableUntilDisplay, setAvailableUntilDisplay] = useState<string | null>(null);
  const [showAvailabilityModal, setShowAvailabilityModal] = useState(false);
  const [isInitialLoginPrompt, setIsInitialLoginPrompt] = useState(false);
  const [savingAvailability, setSavingAvailability] = useState(false);

  // Helper to add hours/minutes for quick availability presets
  const getOffsetTime = (hours: number, minutes: number = 0) => {
    const d = new Date();
    d.setHours(d.getHours() + hours);
    d.setMinutes(d.getMinutes() + minutes);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  };

  // Fetch live availability from backend
  const getDoctorAvailability = async (customDocId?: string) => {
    const targetDocId = customDocId || doctorId || "DOC-0001";
    try {
      const data = await apiRequest(`/api/doctor/get-availability/?doctor_id=${targetDocId}`, {
        method: "GET",
      });
      if (data) {
        const avail = Boolean(data.is_available);
        setIsAvailable(avail);
        if (data.available_until) {
          setAvailableUntilDisplay(data.available_until);
        }
        // If not available and not yet asked during this session, prompt the doctor
        const promptKey = `meditrack_prompted_${targetDocId}_${new Date().toISOString().split("T")[0]}`;
        const alreadyPrompted = sessionStorage.getItem(promptKey);
        if (!avail && !alreadyPrompted) {
          setShowAvailabilityModal(true);
          setIsInitialLoginPrompt(true);
          sessionStorage.setItem(promptKey, "true");
        }
      }
    } catch (e) {
      console.error("Failed to load doctor availability:", e);
    }
  };

  // Update live availability in backend (Supabase)
  const handleUpdateAvailability = async (newAvail: boolean, customTime?: string) => {
    setSavingAvailability(true);
    const chosenTime = customTime || availableUntilTime || "13:00";
    try {
      const data = await apiRequest("/api/doctor/set-availability/", {
        method: "POST",
        body: JSON.stringify({
          doctor_id: doctorId || "DOC-0001",
          doctor_name: doctorName || "Doctor",
          is_available: newAvail,
          available_until: newAvail ? chosenTime : null,
        }),
      });

      if (data) {
        setIsAvailable(Boolean(data.is_available));
        setAvailableUntilDisplay(data.available_until || null);
        if (newAvail && chosenTime) {
          setAvailableUntilTime(chosenTime);
        }
        setShowAvailabilityModal(false);
        setIsInitialLoginPrompt(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update availability";
      alert("Error: " + msg);
    } finally {
      setSavingAvailability(false);
      loadSession(); // going live starts a new session; going offline clears the history list
    }
  };
  const getTasks = async (customDate?: string, customDocId?: string) => {
    const targetDate = customDate || selectedTaskDate;
    const targetDocId = customDocId || doctorId || "DOC-0001";

    setTasksLoading(true);
    setTasksError("");
    try {
      const data = await apiRequest("/get-tasks/", {
        method: "POST",
        body: JSON.stringify({
          doctor_id: targetDocId,
          task_date: targetDate,
        }),
      });

      if (data && data.tasks) {
        setTasks(data.tasks);
      } else {
        setTasks([]);
      }
    } catch (err: unknown) {
      console.error("Error fetching tasks:", err);
      if (err instanceof Error) {
        setTasksError(err.message || "Failed to fetch tasks.");
      } else {
        setTasksError("Failed to fetch tasks.");
      }
      setTasks([]);
    } finally {
      setTasksLoading(false);
    }
  };

  // Create Task Function
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle || !newTaskStartTime || !newTaskEndTime) return;
    setCreatingTask(true);
    try {
      await apiRequest("/create-task/", {
        method: "POST",
        body: JSON.stringify({
          doctor_id: doctorId || "DOC-0001",
          task_date: selectedTaskDate,
          task_title: newTaskTitle,
          task_description: newTaskDescription,
          task_type: newTaskType,
          start_time: newTaskStartTime + ":00",
          end_time: newTaskEndTime + ":00",
          priority: newTaskPriority,
        }),
      });
      setShowNewTaskModal(false);
      setNewTaskTitle("");
      setNewTaskDescription("");
      await getTasks(selectedTaskDate);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create task";
      alert("Error creating task: " + msg);
    } finally {
      setCreatingTask(false);
    }
  };

  // Delete Task Function
  const handleDeleteTask = async (taskId: number) => {
    const ok = await confirmAction({
      title: "Delete this task?",
      message: "The scheduled session will be removed from your day.",
      confirmLabel: "Delete",
      kind: "delete",
    });
    if (!ok) return;
    try {
      await apiRequest(`/delete-task/${taskId}/`, { method: "DELETE" });
      await getTasks(selectedTaskDate);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete task";
      alert("Error deleting task: " + msg);
    }
  };

  // Fetch real doctor queue from backend
  const fetchDoctorQueue = async (customDocId?: string, customDate?: string) => {
    const targetDocId = customDocId || doctorId || "DOC-0001";
    const targetDate = customDate || selectedTaskDate;
    setQueueLoading(true);
    try {
      const data = await apiRequest(
        `/api/doctor/queue/?doctor_id=${encodeURIComponent(targetDocId)}&date=${encodeURIComponent(targetDate)}`
      );
      if (data && data.queue && data.queue.length > 0) {
        // Only what the queue API actually returns. Unknown clinical details stay
        // "not recorded" so sample values are never shown for a real patient.
        const mappedQueue: Patient[] = (data.queue as QueueApiItem[]).map((item) => ({
          id: `PAT-${item.patient_id || item.id}`,
          appointmentId: item.id,
          token: item.token_label || `#${String(item.token_number).padStart(2, "0")}`,
          name: item.patient_name || `Patient ${item.token_number}`,
          age: typeof item.patient_age === "number" ? item.patient_age : null,
          gender: NOT_RECORDED,
          bloodGroup: NOT_RECORDED,
          allergies: [],
          complaint: item.reason || "Routine Medical Consultation",
          labHistory: item.patient_phone && item.patient_phone !== "N/A" ? [`Contact: ${item.patient_phone}`] : [],
          time: item.created_at || "",
          status: item.status,
          phone: item.patient_phone && item.patient_phone !== "N/A" ? item.patient_phone : undefined,
        }));
        setQueue(mappedQueue);
        if (data.stats) {
          setQueueStats(data.stats);
        }
        const servingIdx = mappedQueue.findIndex((p: Patient) => p.status === "serving");
        if (servingIdx !== -1) {
          setCurrentPatientIndex(servingIdx);
        } else {
          const firstWaiting = mappedQueue.findIndex((p: Patient) => p.status === "booked");
          // Everyone is done: no patient is selected (finished ones are in Prescription History).
          setCurrentPatientIndex(firstWaiting);
        }
      } else {
        setQueue([]);
        setQueueStats({ total: 0, waiting: 0, serving: 0, completed: 0, now_serving_token: null });
      }
    } catch (e) {
      console.warn("Failed to load doctor queue:", e);
    } finally {
      setQueueLoading(false);
      loadSession();
    }
  };

  // Call / Serve Patient
  const handleCallPatient = async (targetPatient?: Patient) => {
    const p = targetPatient || queue[currentPatientIndex];
    if (!p?.appointmentId) return;
    setUpdatingQueueStatus(true);
    try {
      await apiRequest("/api/appointments/update-status/", {
        method: "POST",
        body: JSON.stringify({
          appointment_id: p.appointmentId,
          status: "serving",
        }),
      });
      await fetchDoctorQueue();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update queue status";
      alert("Error: " + msg);
    } finally {
      setUpdatingQueueStatus(false);
    }
  };

  // Complete Consultation
  const handleCompleteConsultation = async () => {
    const p = queue[currentPatientIndex];
    if (!p?.appointmentId) return;
    setUpdatingQueueStatus(true);
    try {
      await apiRequest("/api/appointments/update-status/", {
        method: "POST",
        body: JSON.stringify({
          appointment_id: p.appointmentId,
          status: "completed",
        }),
      });
      await fetchDoctorQueue();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to complete consultation";
      alert("Error: " + msg);
    } finally {
      setUpdatingQueueStatus(false);
    }
  };

  // Initialize the doctor session from the server (the signed-in doctor, never a default doctor).
  useEffect(() => {
    let active = true;
    getSession().then(({ user }) => {
      if (!active || !user?.doctorID) return;
      const raw = user.username.replace(/^dr[._\s]*/i, "");
      setDoctorName(`Dr. ${raw.charAt(0).toUpperCase()}${raw.slice(1)}`);
      setDoctorId(user.doctorID);
      getTasks(selectedTaskDate, user.doctorID);
      getDoctorAvailability(user.doctorID);
      fetchDoctorQueue(user.doctorID, selectedTaskDate);
    }).catch((err: unknown) => console.error("Failed to load the doctor session:", err));
    return () => { active = false; };
    // Runs once on mount; the loaders read the date passed in, not later state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep Prescription History in step with the clinic session: it empties when the session ends.
  useEffect(() => {
    if (!doctorId) return;
    const interval = window.setInterval(loadSession, 30000);
    const onFocus = () => loadSession();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", onFocus); };
  }, [doctorId]);

  // Changing the date reloads that day's tasks and queue (in the handler, not an effect).
  const changeTaskDate = (date: string) => {
    setSelectedTaskDate(date);
    if (date && doctorId) {
      getTasks(date);
      fetchDoctorQueue(doctorId, date);
    }
  };

  // Handle Logout
  // Next Patient Action
  const handleNextPatient = async () => {
    const nextWaiting =
      queue.find((p, idx) => idx > currentPatientIndex && p.status === "booked") ||
      queue.find((p) => p.status === "booked");

    if (nextWaiting) {
      const nextIdx = queue.findIndex((p) => p.id === nextWaiting.id);
      setCurrentPatientIndex(nextIdx);
      if (nextWaiting.appointmentId) {
        await handleCallPatient(nextWaiting);
      }
      setIsListening(false);
      setTranscript("");
      setAiAnalysis(null);
    } else if (currentPatientIndex < queue.length - 1) {
      setCurrentPatientIndex((prev) => prev + 1);
      setIsListening(false);
      setTranscript("");
      setAiAnalysis(null);
    } else {
      alert("All queued patients for this session have been completed!");
    }
  };

  // 1. Audio Recording with MediaRecorder + Real-Time Browser Speech Recognition (Chrome si-LK)
  const toggleListening = async () => {
    if (!isListening) {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert("Audio recording is not supported in this browser. Please upload an audio file or type notes.");
          return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";

        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        audioChunksRef.current = [];
        capturedLiveTextRef.current = "";

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        // Initialize Web Speech API for real-time speech dictation in Chrome
        const speechWindow = window as Window & {
          SpeechRecognition?: SpeechRecognitionConstructor;
          webkitSpeechRecognition?: SpeechRecognitionConstructor;
        };
        const SpeechRec = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;

        if (SpeechRec) {
          try {
            const recognizer = new SpeechRec();
            recognizer.continuous = true;
            recognizer.interimResults = true;
            recognizer.lang =
              consultationLanguage === "si" ? "si-LK" : consultationLanguage === "en" ? "en-US" : "si-LK";

            recognizer.onresult = (event) => {
              let finalTranscript = "";
              let interimTranscript = "";
              for (let i = 0; i < event.results.length; i++) {
                const item = event.results[i];
                if (item.isFinal) {
                  finalTranscript += item[0].transcript + " ";
                } else {
                  interimTranscript += item[0].transcript;
                }
              }
              const currentSpeech = (finalTranscript + interimTranscript).trim();
              if (currentSpeech) {
                capturedLiveTextRef.current = currentSpeech;
                setTranscript(currentSpeech);
              }
            };

            recognizer.onerror = (e) => {
              console.warn("Real-time browser speech recognition error, will use Whisper backend:", e);
            };

            recognizer.start();
            speechRecognitionRef.current = recognizer;
          } catch (recErr) {
            console.warn("Could not start Web Speech Recognition:", recErr);
          }
        }

        recorder.onstop = async () => {
          stream.getTracks().forEach((track) => track.stop());
          clearInterval(recordingTimerRef.current);
          setRecordingSeconds(0);

          if (speechRecognitionRef.current) {
            try {
              speechRecognitionRef.current.stop();
            } catch { /* already stopped */ }
            speechRecognitionRef.current = null;
          }

          const liveText = capturedLiveTextRef.current.trim();
          // If browser speech recognition captured high-accuracy live text, analyze immediately:
          if (liveText && liveText.length > 5) {
            await handleAnalyzeVoiceConsultationWithText(liveText);
          } else {
            // Otherwise, send recorded audio directly to backend Whisper ASR:
            const audioBlob = new Blob(audioChunksRef.current, {
              type: recorder.mimeType || "audio/webm",
            });
            if (audioBlob.size > 0) {
              await handleSendAudioToWhisper(audioBlob);
            }
          }
        };

        recorder.start(250);
        setMediaRecorder(recorder);
        setIsListening(true);
        setRecordingSeconds(0);
        recordingTimerRef.current = setInterval(() => {
          setRecordingSeconds((prev) => prev + 1);
        }, 1000);
      } catch (err: unknown) {
        console.error("Microphone access error:", err);
        alert("Microphone access was denied or is unavailable. Please allow mic permissions or upload an audio file.");
      }
    } else {
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch { /* already stopped */ }
        speechRecognitionRef.current = null;
      }
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        try {
          mediaRecorder.requestData();
        } catch { /* already stopped */ }
        mediaRecorder.stop();
      }
      setIsListening(false);
      clearInterval(recordingTimerRef.current);
    }
  };

  // 2. Direct Audio Pipeline to Backend Whisper ASR + Clinical AI Diagnostic Model
  const handleSendAudioToWhisper = async (audioBlobOrFile: Blob | File) => {
    setIsWhisperTranscribing(true);
    setAnalyzingAi(true);
    try {
      const formData = new FormData();
      formData.append("audio", audioBlobOrFile, "consultation_recording.webm");
      formData.append("patient_id", String(currentPatient?.id || 12));
      formData.append("doctor_id", String(doctorId || 2));
      formData.append("location", currentPatient?.location || "Colombo District");
      formData.append("language", consultationLanguage);
      formData.append("vitals", JSON.stringify(doctorVitals));

      const res = await fetch(`${apiBaseUrl()}/api/consultation/analyze-voice/`, {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (data && (data.status === "success" || data.status === "warning" || data.payload)) {
        if (data.payload?.transcript_summary) {
          setTranscript(data.payload.transcript_summary);
        }
        if (data.payload) {
          setAiAnalysis(data.payload);
          setSelectedCondition(null);
          scrollToVoiceResult();
          const detectedV = data.payload.clinical_vitals || data.payload.extracted_clinical_notes?.vital_signs_mentioned;
          if (detectedV) {
            setDoctorVitals(prev => ({
              heart_rate: prev.heart_rate || detectedV.heart_rate || "",
              blood_pressure: prev.blood_pressure || detectedV.blood_pressure || "",
              temperature: prev.temperature || detectedV.temperature || "",
              spo2: prev.spo2 || detectedV.spo2 || "",
              respiratory_rate: prev.respiratory_rate || detectedV.respiratory_rate || "",
              stethoscope_auscultation: prev.stethoscope_auscultation && prev.stethoscope_auscultation !== "Normal Vesicular (Clear)"
                ? prev.stethoscope_auscultation
                : (detectedV.stethoscope_auscultation || "Normal Vesicular (Clear)"),
            }));
          }
        }
      } else {
        alert(data.message || data.error || "Failed to process audio with Whisper.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Audio upload failed";
      alert("Error: " + msg);
    } finally {
      setIsWhisperTranscribing(false);
      setAnalyzingAi(false);
    }
  };

  // 3. Audio File Upload Handler (.wav, .mp3, .m4a, .webm)
  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleSendAudioToWhisper(file);
    if (e.target) e.target.value = "";
  };

  // Analyze Voice Consultation with Backend AI Model
  const handleAnalyzeVoiceConsultationWithText = async (textToAnalyze: string) => {
    if (!textToAnalyze.trim()) {
      alert("Please record or enter consultation notes first.");
      return;
    }

    setAnalyzingAi(true);
    try {
      const data = await apiRequest("/api/consultation/analyze-voice/", {
        method: "POST",
        body: JSON.stringify({
          transcript: textToAnalyze,
          patient_id: currentPatient?.id || 12,
          doctor_id: doctorId || 2,
          location: currentPatient?.location || "Colombo District",
          language: consultationLanguage,
          vitals: doctorVitals,
        }),
      });

      if (data && (data.status === "success" || data.status === "warning" || data.payload)) {
        setAiAnalysis(data.payload);
        setSelectedCondition(null);
        scrollToVoiceResult();
        const detectedV = data.payload.clinical_vitals || data.payload.extracted_clinical_notes?.vital_signs_mentioned;
        if (detectedV) {
          setDoctorVitals(prev => ({
            heart_rate: prev.heart_rate || detectedV.heart_rate || "",
            blood_pressure: prev.blood_pressure || detectedV.blood_pressure || "",
            temperature: prev.temperature || detectedV.temperature || "",
            spo2: prev.spo2 || detectedV.spo2 || "",
            respiratory_rate: prev.respiratory_rate || detectedV.respiratory_rate || "",
            stethoscope_auscultation: prev.stethoscope_auscultation && prev.stethoscope_auscultation !== "Normal Vesicular (Clear)"
              ? prev.stethoscope_auscultation
              : (detectedV.stethoscope_auscultation || "Normal Vesicular (Clear)"),
          }));
        }
      } else {
        alert(data.message || data.error || "AI Model could not identify clinical symptoms from this text.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Voice analysis failed";
      alert("Error: " + msg);
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleAnalyzeVoiceConsultation = async () => {
    await handleAnalyzeVoiceConsultationWithText(transcript);
  };

  // Search this session's prescriptions (patient, token, diagnosis or medicine).
  const query = historySearch.trim().toLowerCase();
  const sessionHistory = session.items.filter((rx) => !query || [rx.patient.name, rx.token ?? "", rx.diagnosis, ...rx.medicines.map((m) => m.name)]
    .some((value) => value.toLowerCase().includes(query)));
  // Patients who are done (prescription sent) leave the queue and appear in Prescription History.
  const activeQueue = queue.map((p, idx) => ({ p, idx })).filter(({ p }) => p.status !== "completed");

  return (
    <div className="flex flex-1 flex-col text-slate-900">
      
      {/* ========================================================================= */}
      {/* 1. TOP HEADER: Site Logo (Left), Doctor Info, Settings, Logout (Right)    */}
      {/* ========================================================================= */}
      <div className="mx-auto w-full max-w-[1700px] px-4 pt-6 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Consultation Room</h1>
          <p className="mt-1 text-xs text-slate-500">Today&apos;s appointment queue, the patient in front of you, AI voice consultation analysis and prescription history.</p>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* MAIN BODY: 2 COLUMNS                                                      */}
      {/* Column 1 (4/12): Live Consultation Queue + Past Prescription History      */}
      {/* Column 2 (8/12): Current Patient & Voice Diagnostic Engine (wide)         */}
      {/* ========================================================================= */}
      <main className="flex-grow max-w-[1700px] w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* ======================================================================= */}
        {/* ======================================================================= */}
        {/* COLUMN 1: "Next Patient" Queue OR Doctor Scheduled Tasks (get_tasks)    */}
        {/* ======================================================================= */}
        <div className="lg:col-span-4 space-y-4">

          {/* Tab Switcher: Queue vs Tasks */}
          <div className="flex p-1 bg-slate-200/80 rounded-2xl border border-slate-300/60">
            <button
              onClick={() => setSidebarTab("queue")}
              className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                sidebarTab === "queue"
                  ? "bg-white text-purple-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Queue ({queue.length})</span>
            </button>
            <button
              onClick={() => setSidebarTab("tasks")}
              className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                sidebarTab === "tasks"
                  ? "bg-white text-purple-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule ({tasks.length})</span>
            </button>
          </div>

          {/* VIEW A: CONSULTATION QUEUE */}
          {sidebarTab === "queue" && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">Live Consultation Queue</span>
                  <span className="text-[10px] text-slate-400">
                    {queue.length > 0 ? `Patient ${currentPatientIndex + 1} of ${queue.length}` : "No active bookings"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => fetchDoctorQueue()}
                    disabled={queueLoading}
                    className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-all cursor-pointer"
                    title="Refresh Live Queue"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${queueLoading ? "animate-spin text-purple-600" : ""}`} />
                  </button>
                  <span className="text-xs font-bold bg-purple-50 text-purple-700 px-2.5 py-0.5 rounded-full border border-purple-200">
                    Live ({queue.length})
                  </span>
                </div>
              </div>

              {/* Live Queue Statistics Strip */}
              <div className="grid grid-cols-4 gap-1 p-2 bg-slate-50 rounded-2xl border border-slate-200/80 text-center">
                <div className="p-1">
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Total</span>
                  <span className="text-xs font-black text-slate-800">{queueStats.total || queue.length}</span>
                </div>
                <div className="p-1 border-l border-slate-200">
                  <span className="text-[9px] uppercase font-bold text-amber-600 block">Waiting</span>
                  <span className="text-xs font-black text-amber-700">{queueStats.waiting}</span>
                </div>
                <div className="p-1 border-l border-slate-200">
                  <span className="text-[9px] uppercase font-bold text-purple-600 block">Serving</span>
                  <span className="text-xs font-black text-purple-700">{queueStats.serving}</span>
                </div>
                <div className="p-1 border-l border-slate-200">
                  <span className="text-[9px] uppercase font-bold text-emerald-600 block">Done</span>
                  <span className="text-xs font-black text-emerald-700">{queueStats.completed}</span>
                </div>
              </div>

              {/* Doctor Availability Live Alert in Queue */}
              {!isAvailable ? (
                <div 
                  onClick={() => {
                    setIsInitialLoginPrompt(false);
                    setShowAvailabilityModal(true);
                  }}
                  className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between cursor-pointer hover:bg-amber-100/70 transition-all shadow-xs"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <div>
                      <div className="text-[11px] font-bold text-amber-900">Currently Offline</div>
                      <div className="text-[10px] text-amber-700">Patients cannot book live queue tokens</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-extrabold bg-amber-600 text-white px-2.5 py-1 rounded-xl shadow-xs hover:bg-amber-700">
                    Go Live
                  </span>
                </div>
              ) : (
                <div 
                  onClick={() => {
                    setIsInitialLoginPrompt(false);
                    setShowAvailabilityModal(true);
                  }}
                  className="p-3 bg-emerald-50/90 border border-emerald-200 rounded-2xl flex items-center justify-between cursor-pointer hover:bg-emerald-100/80 transition-all shadow-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600"></span>
                    </span>
                    <div>
                      <div className="text-[11px] font-bold text-emerald-900">Accepting Appointments</div>
                      <div className="text-[10px] text-emerald-700">Until {availableUntilDisplay || availableUntilTime} &bull; Click to adjust</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-white border border-emerald-300 px-2 py-0.5 rounded-lg shadow-xs">
                    Adjust
                  </span>
                </div>
              )}

              {/* DYNAMIC CALL / SERVE / COMPLETE BUTTONS */}
              {currentPatient ? (
                <div className="space-y-2">
                  {currentPatient.status === "serving" ? (
                    <button
                      onClick={handleCompleteConsultation}
                      disabled={updatingQueueStatus}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 hover:shadow-emerald-600/35 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{updatingQueueStatus ? "Updating..." : `Complete Consultation (${currentPatient.token})`}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleCallPatient(currentPatient)}
                      disabled={updatingQueueStatus}
                      className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold text-xs shadow-md shadow-purple-600/20 hover:shadow-purple-600/35 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Radio className="w-4 h-4 animate-pulse" />
                      <span>{updatingQueueStatus ? "Updating..." : `Call & Serve Token ${currentPatient.token}`}</span>
                    </button>
                  )}

                  <button
                    onClick={handleNextPatient}
                    disabled={updatingQueueStatus}
                    className="w-full py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Next Patient in Queue</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : null}

              {/* Waiting Queue List or Empty State */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Queue Timeline</div>
                
                {activeQueue.length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 border border-slate-200/80 rounded-2xl text-xs text-slate-500 space-y-2">
                    <Users className="w-7 h-7 text-purple-400 mx-auto" />
                    <p className="font-bold text-slate-800">{queue.length ? "Everyone has been seen" : "No Patients in Queue"}</p>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {queue.length
                        ? "Patients you prescribed for are listed in Prescription History below."
                        : "No appointments booked for today yet. Patients who book from the Patient Portal appear here automatically."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[550px] overflow-y-auto pr-1">
                    {activeQueue.map(({ p, idx }) => {
                      const isActive = idx === currentPatientIndex;
                      const isServing = p.status === "serving";
                      const isCompleted = p.status === "completed";

                      return (
                        <div
                          key={p.id}
                          onClick={() => setCurrentPatientIndex(idx)}
                          className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                            isActive
                              ? "bg-purple-50/80 border-purple-300 shadow-sm"
                              : isServing
                                ? "bg-emerald-50/70 border-emerald-200"
                                : isCompleted
                                  ? "bg-slate-50/80 border-slate-200 opacity-60"
                                  : "bg-white border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className={`text-xs font-black px-2 py-1 rounded-xl ${
                              isServing
                                ? "bg-emerald-600 text-white shadow-sm"
                                : isActive
                                  ? "bg-purple-600 text-white shadow-sm"
                                  : isCompleted
                                    ? "bg-slate-200 text-slate-700"
                                    : "bg-slate-100 text-slate-700"
                            }`}>
                              {p.token}
                            </span>
                            <div>
                              <h4 className="text-xs font-bold text-slate-900 leading-snug">{p.name}</h4>
                              <span className="text-[10px] text-slate-500">{ageText(p.age)}{p.gender !== NOT_RECORDED && <> &bull; {p.gender}</>}</span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {p.time}
                            </span>
                            {isServing && (
                              <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wide flex items-center gap-1 justify-end">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                                In Consultation
                              </span>
                            )}
                            {!isServing && isActive && (
                              <span className="text-[9px] font-bold text-purple-700 uppercase tracking-wide">
                                Selected
                              </span>
                            )}
                            {isCompleted && (
                              <span className="text-[9px] font-bold text-slate-500 flex items-center gap-0.5 justify-end">
                                <CheckCircle2 className="w-3 h-3" /> Done
                              </span>
                            )}
                            {!isServing && !isCompleted && !isActive && (
                              <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wide">
                                Waiting
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>
          )}

          {/* VIEW B: DOCTOR TASKS & SCHEDULE (get_tasks) */}
          {sidebarTab === "tasks" && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
              
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    Doctor Schedule
                  </span>
                  <span className="text-[10px] text-slate-400">Doctor ID: {doctorId}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => getTasks(selectedTaskDate)}
                    disabled={tasksLoading}
                    className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-all cursor-pointer"
                    title="Reload Tasks"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${tasksLoading ? "animate-spin text-purple-600" : ""}`} />
                  </button>
                  <button
                    onClick={() => setShowNewTaskModal(true)}
                    className="px-2.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Task</span>
                  </button>
                </div>
              </div>

              {/* Date Filter Input */}
              <div className="p-2.5 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-purple-600" />
                  Date:
                </span>
                <input
                  type="date"
                  value={selectedTaskDate}
                  onChange={(e) => changeTaskDate(e.target.value)}
                  className="px-2 py-1 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-purple-600 cursor-pointer"
                />
              </div>

              {/* Error Alert */}
              {tasksError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{tasksError}</span>
                </div>
              )}

              {/* Tasks List */}
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {tasksLoading ? (
                  <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
                    <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
                    <span>Fetching doctor tasks...</span>
                  </div>
                ) : tasks.length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 border border-slate-200/80 rounded-2xl text-xs text-slate-500 space-y-2">
                    <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                    <p className="font-semibold text-slate-700">No tasks on this date</p>
                    <p className="text-[11px] text-slate-400">No scheduled consultations or surgeries found.</p>
                    <button
                      onClick={() => setShowNewTaskModal(true)}
                      className="mt-2 text-xs font-bold text-purple-700 hover:underline cursor-pointer block mx-auto"
                    >
                      + Add a task now
                    </button>
                  </div>
                ) : (
                  tasks.map((task) => {
                    const priorityBadge = {
                      urgent: "bg-rose-100 text-rose-800 border-rose-200",
                      high: "bg-amber-100 text-amber-800 border-amber-200",
                      medium: "bg-blue-100 text-blue-800 border-blue-200",
                      low: "bg-slate-100 text-slate-700 border-slate-200",
                    }[(task.priority || "medium").toLowerCase()] || "bg-slate-100 text-slate-700";

                    return (
                      <div
                        key={task.task_id}
                        className="p-3.5 bg-white border border-slate-200 rounded-2xl hover:border-purple-300 transition-all space-y-2 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-bold text-xs text-slate-900 block leading-tight">
                              {task.task_title}
                            </span>
                            <span className="text-[10px] font-semibold text-purple-700 capitalize">
                              {task.task_type}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${priorityBadge}`}>
                              {task.priority}
                            </span>
                            <button
                              onClick={() => handleDeleteTask(task.task_id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                              title="Delete Task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {task.task_description && (
                          <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                            {task.task_description}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px] font-mono text-slate-600">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-purple-600" />
                            {task.start_time.slice(0, 5)} - {task.end_time.slice(0, 5)}
                          </span>
                          {task.is_completed ? (
                            <span className="text-emerald-600 font-bold flex items-center gap-1 text-[10px]">
                              <CheckCircle2 className="w-3 h-3" /> Completed
                            </span>
                          ) : (
                            <span className="text-amber-600 font-bold text-[10px]">Scheduled</span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

            </div>
          )}


          {/* Prescription History: patients prescribed for in this clinic session. A patient moves here
              when their prescription is approved and sent; the list clears when the session ends. */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-50 text-purple-700 border border-purple-200">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">Prescription History</h3>
                  <p className="text-[10px] text-slate-500">
                    {session.active
                      ? `This clinic session${session.ends_at ? ` · clears at ${session.ends_at}` : ""}`
                      : "Shown while your clinic session is live"}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold bg-purple-50 text-purple-700 px-2.5 py-0.5 rounded-full border border-purple-200">
                {session.items.length} {session.items.length === 1 ? "patient" : "patients"}
              </span>
            </div>

            {session.items.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search patient, token, diagnosis or medicine..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-purple-600"
                />
              </div>
            )}

            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {sessionHistory.length === 0 ? (
                <div className="py-10 text-center text-xs">
                  <History className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="font-semibold text-slate-500">
                    {!session.active ? "No clinic session running" : session.items.length ? "No match for your search" : "No prescriptions yet in this session"}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {!session.active
                      ? "Go live to start a session. The list clears when the session ends."
                      : "When you approve a patient's prescription, they move here from the queue."}
                  </p>
                </div>
              ) : (
                sessionHistory.map((rx) => {
                  const open = openRxId === rx.id;
                  return (
                    <div key={rx.id} className={`rounded-2xl border transition-all ${open ? "bg-purple-50/60 border-purple-300" : "bg-slate-50/70 border-slate-200 hover:bg-slate-100/70"}`}>
                      <button type="button" onClick={() => setOpenRxId(open ? null : rx.id)} aria-expanded={open}
                        className="w-full flex items-center gap-3 p-3 text-left">
                        <span className="text-xs font-black px-2 py-1 rounded-xl bg-slate-200 text-slate-700 shrink-0">{rx.token ?? "—"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold text-slate-900">{rx.patient.name}</span>
                          <span className="block text-[10px] text-slate-500">
                            {new Date(rx.issued_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · {rx.medicines.length} medicine{rx.medicines.length === 1 ? "" : "s"}
                          </span>
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> {rx.diagnosis}
                        </span>
                      </button>
                      {open && (
                        <div className="space-y-1.5 border-t border-slate-200/60 px-3 pb-3 pt-2">
                          {rx.medicines.map((med, mIdx) => (
                            <div key={mIdx} className="flex justify-between items-center gap-2 text-xs bg-white p-2 rounded-xl border border-slate-200/50">
                              <span className="flex items-center gap-1.5 min-w-0">
                                <Pill className="w-3 h-3 text-purple-600 shrink-0" />
                                <span className="font-bold text-slate-800 text-[11px] truncate">{med.name}</span>
                              </span>
                              <span className="text-right shrink-0">
                                <span className="text-[10px] text-slate-600 font-mono font-semibold block">{med.dosage}</span>
                                <span className="text-[9px] text-slate-400 block">{[med.frequency, med.duration].filter(Boolean).join(" · ")}</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* ======================================================================= */}
        {/* COLUMN 2: Current Patient Details + Voice Diagnostic Engine (8 / 12)    */}
        {/* ======================================================================= */}
        <div className="lg:col-span-8 space-y-6">

          {/* --------------------------------------------------------------------- */}
          {/* A. CURRENT PATIENT DETAILS BANNER                                    */}
          {/* --------------------------------------------------------------------- */}
          <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            {currentPatient ? (
              <div className="space-y-4">
                
                {/* Header Row: Avatar, Name, Age, Allergies */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3.5">
                    <div className="w-13 h-13 rounded-2xl bg-purple-100 border border-purple-200 flex items-center justify-center text-purple-700 text-2xl shadow-sm">
                      <User className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-extrabold text-slate-900">{currentPatient.name}</h2>
                        <span className="text-xs bg-purple-100 text-purple-700 font-bold px-2 py-0.5 rounded-full">
                          Token {currentPatient.token}
                        </span>
                        {currentPatient.status === "serving" ? (
                          <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping"></span>
                            In Consultation
                          </span>
                        ) : currentPatient.status === "completed" ? (
                          <span className="text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Completed
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-0.5 rounded-full shadow-xs">
                            Waiting in Queue
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-slate-500 font-semibold">
                          ID: {currentPatient.id}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-medium mt-1">
                        <span><strong>Age:</strong> {currentPatient.age == null ? NOT_RECORDED : `${currentPatient.age} Yrs`}</span>
                        {currentPatient.phone && (
                          <>
                            <span className="text-slate-300">&bull;</span>
                            <span><strong>Phone:</strong> {currentPatient.phone}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Allergies are reviewed and saved in Step 2 of the Prescription Workspace; shown here only when known. */}
                  {currentPatient.allergies.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Allergies:</span>
                      {currentPatient.allergies.map((allergy, i) => (
                        <span key={i} className="text-[11px] bg-rose-50 text-rose-700 border border-rose-200 font-bold px-2.5 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
                          <AlertCircle className="w-3 h-3 text-rose-600" />
                          {allergy}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Reason for visit, as given by the patient when booking */}
                <p className="flex items-start gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800">
                  <HeartPulse className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-600" />
                  <span><strong className="font-bold text-slate-500">Reason for visit:</strong> {currentPatient.complaint}</span>
                </p>

              </div>
            ) : (
              <div className="py-8 text-center text-slate-500 text-xs">
                No patient currently selected.
              </div>
            )}
          </section>

          {/* --------------------------------------------------------------------- */}
          {/* B. CENTRAL AI VOICE CONSULTATION (THE PROMINENT MIC (( 🎙️ )) )        */}
          {/* --------------------------------------------------------------------- */}
          <section className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm flex flex-col items-center justify-center text-center relative overflow-hidden">
            
            {/* Background Glow when Listening */}
            {isListening && (
              <div className="absolute inset-0 bg-purple-500/5 pointer-events-none animate-pulse" />
            )}

            <span className="text-xs font-bold uppercase tracking-widest text-purple-700 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-purple-600" />
              Live Consultation Voice Diagnostic Engine
            </span>
            <p className="text-xs text-slate-500 max-w-md mb-4">
              Click the microphone to record clinical dialogue. AI automatically captures symptoms and medication requests.
            </p>

            {/* Consultation Language Selector Pill */}
            <div className="mb-5 flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 shadow-inner">
              <span className="text-[11px] font-semibold text-slate-500 px-2">Speech Lang:</span>
              <button
                type="button"
                onClick={() => setConsultationLanguage("si")}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  consultationLanguage === "si"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                }`}
              >
                Sinhala
              </button>
              <button
                type="button"
                onClick={() => setConsultationLanguage("en")}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  consultationLanguage === "en"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setConsultationLanguage("auto")}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                  consultationLanguage === "auto"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                }`}
              >
                Auto
              </button>
            </div>

            {/* Central Animated Mic Button & Recording Controls */}
            <div className="relative mb-5 flex flex-col items-center">
              {isListening && (
                <>
                  <div className="absolute -inset-4 rounded-full bg-rose-500/20 animate-ping" />
                  <div className="absolute -inset-8 rounded-full bg-rose-500/10 animate-pulse" />
                </>
              )}

              <button
                onClick={toggleListening}
                disabled={isWhisperTranscribing}
                className={`relative w-24 h-24 rounded-full flex flex-col items-center justify-center transition-all duration-300 shadow-xl cursor-pointer disabled:opacity-50 ${
                  isListening
                    ? "bg-rose-600 text-white shadow-rose-600/40 scale-105"
                    : isWhisperTranscribing
                    ? "bg-purple-600 text-white shadow-purple-600/40 animate-pulse"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-2 border-slate-300 hover:border-purple-400"
                }`}
              >
                {isWhisperTranscribing ? (
                  <>
                    <RefreshCw className="w-8 h-8 animate-spin" />
                    <span className="text-[9px] font-bold mt-1">Whisper...</span>
                  </>
                ) : isListening ? (
                  <>
                    <Mic className="w-9 h-9 animate-bounce" />
                    <span className="text-[10px] font-bold mt-1">
                      {String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:
                      {String(recordingSeconds % 60).padStart(2, "0")}
                    </span>
                  </>
                ) : (
                  <>
                    <MicOff className="w-8 h-8 text-slate-500" />
                    <span className="text-[10px] font-bold text-slate-500 mt-1">Record Audio</span>
                  </>
                )}
              </button>

              {/* Status Indicator under Mic */}
              <div className="mt-3 flex items-center gap-2">
                {isListening ? (
                  <span className="text-xs font-bold text-rose-600 flex items-center gap-1.5 animate-pulse">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600"></span>
                    Recording live consultation audio... Click mic to stop & transcribe with Whisper
                  </span>
                ) : isWhisperTranscribing ? (
                  <span className="text-xs font-bold text-purple-600 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    OpenAI Whisper ASR is transcribing clinical audio...
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 font-medium">Or</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold border border-purple-200 transition-all cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Audio File (.wav/.mp3/.webm)
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioFileUpload}
                      className="hidden"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Live Real-time Transcript Area */}
            <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-purple-600" />
                  Real-Time Clinical Transcript
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                    Auto Speaker &amp; Symptoms Detection
                  </span>
                  {isListening && (
                    <span className="flex items-center gap-1.5 text-[10px] text-purple-700 font-bold bg-purple-100 px-2 py-0.5 rounded-full">
                      <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping"></span>
                      Capturing Audio
                    </span>
                  )}
                </div>
              </div>
              {/* Read-only: filled only by the recorded or uploaded consultation audio. */}
              <textarea
                value={transcript}
                readOnly
                aria-label="Consultation transcript from audio"
                rows={3}
                className="w-full bg-transparent border-none text-xs text-slate-800 focus:outline-none resize-none font-medium leading-relaxed"
                placeholder={isListening ? "Listening… the transcript appears here as the consultation is spoken." : "Record or upload the consultation audio. The transcript appears here."}
              />

              {/* Action Buttons: Clear & Analyze with AI Engine */}
              <div className="mt-3 flex items-center justify-between pt-2.5 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setTranscript("");
                    setAiAnalysis(null);
                  }}
                  className="text-[11px] font-bold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  Clear Notes
                </button>
                <button
                  type="button"
                  disabled={analyzingAi || !transcript.trim()}
                  onClick={handleAnalyzeVoiceConsultation}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-purple-600/25 transition-all cursor-pointer disabled:opacity-50"
                >
                  {analyzingAi ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Analyzing with AI Engine...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Extract Symptoms & Predict Condition
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* AI DIAGNOSTIC & CLINICAL INTELLIGENCE RESULTS CARD */}
            {aiAnalysis && (() => {
              const activeDiagnosis = selectedCondition || aiAnalysis.primary_diagnosis;
              const isValidCondition = activeDiagnosis &&
                activeDiagnosis.condition_code !== "NO_SPEECH_DETECTED" &&
                activeDiagnosis.condition_code !== "UNCLASSIFIED_OUT_OF_SCOPE";

              return (
              <div id="voice-analysis-result" className="w-full mt-4 scroll-mt-24 bg-gradient-to-br from-purple-50/90 via-white to-indigo-50/90 border border-purple-200 rounded-3xl p-5 text-left shadow-md space-y-4 animate-in fade-in slide-in-from-top-3 duration-300">
                
                {/* 1. TOP SECTION: Potential Clinical Conditions (Candidate Cards at the Very Top) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-purple-100">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-purple-600 bg-purple-100/80 px-2.5 py-0.5 rounded-full">
                        Supported conditions
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        (Select 1 to Confirm &amp; Proceed)
                      </span>
                    </div>
                    {selectedCondition ? (
                      <span className="text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 rounded-lg flex items-center gap-1.5 shadow-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Doctor Selected: {selectedCondition.condition_label}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2.5 py-0.5 rounded-md">
                        Auto-Selected: {activeDiagnosis?.condition_label}
                      </span>
                    )}
                  </div>

                  {/* Symptoms also fit a condition outside the supported conditions (the hidden one is not named). */}
                  {aiAnalysis.condition_scope?.outside_scope_alert && (
                    <div role="alert" className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
                      aiAnalysis.condition_scope.outside_scope_alert.serious
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}>
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{aiAnalysis.condition_scope.outside_scope_alert.message}</span>
                    </div>
                  )}

                  {/* Candidate Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* Primary Prediction Card */}
                    {aiAnalysis.primary_diagnosis && (
                      <button
                        type="button"
                        onClick={() => setSelectedCondition(aiAnalysis.primary_diagnosis ?? null)}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                          activeDiagnosis?.condition_code === aiAnalysis.primary_diagnosis.condition_code
                            ? "bg-purple-600 text-white border-purple-700 shadow-md ring-2 ring-purple-300"
                            : "bg-white text-slate-800 border-slate-200 hover:border-purple-300 hover:bg-purple-50/50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                            activeDiagnosis?.condition_code === aiAnalysis.primary_diagnosis.condition_code
                              ? "bg-white/25 text-white"
                              : "bg-purple-100 text-purple-800"
                          }`}>
                            {aiAnalysis.primary_diagnosis.condition_code === "UNCLASSIFIED_OUT_OF_SCOPE" ? "No specific match" : "AI Top Match"}
                          </span>
                          {!!aiAnalysis.primary_diagnosis.confidence && (
                            <span className="text-xs font-black" title="How well the heard findings match this condition (not a probability)">
                              {Math.round(aiAnalysis.primary_diagnosis.confidence * 100)}% match
                            </span>
                          )}
                        </div>
                        <p className="font-extrabold text-sm mt-1.5 leading-snug">{aiAnalysis.primary_diagnosis.condition_label}</p>
                        <span className="text-[10px] opacity-80 block mt-1">
                          {aiAnalysis.primary_diagnosis.condition_code === "UNCLASSIFIED_OUT_OF_SCOPE"
                            ? aiAnalysis.primary_diagnosis.clinical_description || "Choose a possible condition below after clinical assessment."
                            : <>ICD-10: {aiAnalysis.primary_diagnosis.icd_10_code || "R69"} &bull; {aiAnalysis.primary_diagnosis.severity_level || "Standard"}</>}
                        </span>
                        {!!aiAnalysis.primary_diagnosis.evidence?.length && (
                          <span className="text-[10px] opacity-90 block mt-1">Heard: {aiAnalysis.primary_diagnosis.evidence.join(", ")}</span>
                        )}
                      </button>
                    )}

                    {/* Differential Candidate Cards */}
                    {aiAnalysis.differential_diagnoses?.map((diff, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedCondition(diff)}
                        className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                          activeDiagnosis?.condition_code === diff.condition_code
                            ? "bg-purple-600 text-white border-purple-700 shadow-md ring-2 ring-purple-300"
                            : "bg-white text-slate-800 border-slate-200 hover:border-purple-300 hover:bg-purple-50/50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                            activeDiagnosis?.condition_code === diff.condition_code
                              ? "bg-white/25 text-white"
                              : "bg-slate-100 text-slate-700"
                          }`}>
                            Alternative #{idx + 1}
                          </span>
                          <span className="text-xs font-black" title="How well the heard findings match this condition (not a probability)">
                            {Math.round((diff.confidence || 0) * 100)}% match
                          </span>
                        </div>
                        <p className="font-extrabold text-sm mt-1.5 leading-snug">{diff.condition_label}</p>
                        <span className="text-[10px] opacity-80 block mt-1">
                          ICD-10: {diff.icd_10_code || "R69"}
                        </span>
                        {!!diff.evidence?.length && (
                          <span className="text-[10px] opacity-90 block mt-1">Heard: {diff.evidence.join(", ")}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Extracted Clinical Symptoms Badges */}
                <div className="pt-2 border-t border-purple-100/70 space-y-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                    Extracted Clinical Symptoms ({aiAnalysis.extracted_symptoms?.length || 0}):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {aiAnalysis.extracted_symptoms?.length ? (
                      aiAnalysis.extracted_symptoms.map((sym, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] font-semibold bg-white border border-purple-200 text-slate-800 px-2.5 py-1 rounded-xl flex items-center gap-1.5 shadow-xs"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-600"></span>
                          {sym.symptom_label}
                          <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-md ${
                            sym.severity === "severe"
                              ? "bg-rose-100 text-rose-700"
                              : sym.severity === "moderate"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-slate-100 text-slate-600"
                          }`}>
                            {sym.severity}
                          </span>
                          {sym.duration && sym.duration !== "unspecified" && (
                            <span className="text-[9px] text-slate-500">
                              ({sym.duration})
                            </span>
                          )}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400 italic">No recognizable symptoms extracted yet.</span>
                    )}
                  </div>
                </div>

                {/* 3. Negated Symptoms Excluded */}
                {!!aiAnalysis.negated_symptoms_excluded?.length && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Negated / Excluded:</span>
                    <div className="flex flex-wrap gap-1">
                      {aiAnalysis.negated_symptoms_excluded.map((neg: string, idx: number) => (
                        <span key={idx} className="text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-md line-through">
                          {neg.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Doctor Inquiries & Questions Saved */}
                {!!aiAnalysis.doctor_questions?.length && (
                  <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wide text-blue-800 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-blue-600" />
                      Doctor Inquiries &amp; Questions Saved:
                    </span>
                    <ul className="text-xs text-blue-950 font-medium space-y-1">
                      {aiAnalysis.doctor_questions.map((q: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="font-bold text-blue-600">&bull;</span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 5. Doctor vs Patient Dialogue Breakdown */}
                {!!aiAnalysis.clinical_dialogue_turns?.length && (
                  <div className="pt-2 border-t border-purple-100/70 space-y-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-purple-600" />
                      Doctor vs Patient Dialogue Breakdown:
                    </span>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {aiAnalysis.clinical_dialogue_turns.map((turn, idx) => (
                        <div
                          key={idx}
                          className={`flex items-start gap-2 p-2 rounded-xl text-xs ${
                            turn.speaker === "doctor"
                              ? "bg-blue-50/80 border border-blue-100 text-blue-950"
                              : "bg-emerald-50/80 border border-emerald-100 text-emerald-950"
                          }`}
                        >
                          <span
                            className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md shrink-0 ${
                              turn.speaker === "doctor"
                                ? "bg-blue-600 text-white"
                                : "bg-emerald-600 text-white"
                            }`}
                          >
                            {turn.speaker === "doctor" ? "🩺 Doctor" : "👤 Patient"}
                          </span>
                          <span className="leading-relaxed font-medium">{turn.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 6. Clinical Allergies & Safety Warnings Alert */}
                {!!aiAnalysis.extracted_clinical_notes?.patient_reported_allergies?.length && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        <span className="text-xs font-black text-rose-950 uppercase tracking-wide">
                          Critical Allergy Contraindication Alert
                        </span>
                      </div>
                      <span className="text-[9px] font-extrabold uppercase bg-rose-600 text-white px-2 py-0.5 rounded-md">
                        Doctor Attention Required
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="text-[10px] font-bold text-rose-800 self-center">Reported Drug Allergens:</span>
                      {aiAnalysis.extracted_clinical_notes.patient_reported_allergies.map((allergen: string, idx: number) => (
                        <span key={idx} className="text-[11px] font-extrabold bg-white border border-rose-300 text-rose-700 px-2.5 py-0.5 rounded-lg shadow-2xs">
                          &bull; {allergen}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 7. Recommended Precautions */}
                {!!aiAnalysis.recommended_precautions?.length && (
                  <div className="pt-2 border-t border-purple-100/70">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block mb-1">
                      Recommended Clinical Precautions:
                    </span>
                    <ul className="text-xs text-slate-700 space-y-1 font-medium">
                      {aiAnalysis.recommended_precautions.map((prec: string, idx: number) => (
                        <li key={idx} className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{prec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 8. 1-Click Action Button: open the Prescription Workspace */}
                <div className="pt-3 border-t border-purple-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">
                      {isValidCondition
                        ? `Ready for Prescription Decision Support (${activeDiagnosis?.condition_label})`
                        : "Diagnosis Selection Required"}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {isValidCondition
                        ? "Opens the Prescription Workspace with this diagnosis and the patient's symptoms"
                        : "Please select a candidate condition above or record clinical notes"}
                    </span>
                  </div>
                  {isValidCondition ? (
                    <button
                      type="button"
                      onClick={() => proceedToPrescriptionWorkspace(activeDiagnosis)}
                      disabled={handoffBusy}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm shadow-purple-600/20 transition-all cursor-pointer"
                    >
                      {handoffBusy ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Pill className="w-3.5 h-3.5" />
                      )}
                      {handoffBusy ? "Opening patient in Prescription Workspace..." : "Accept & Proceed to Prescription Workspace"}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="px-4 py-2 rounded-xl bg-slate-200 text-slate-400 text-xs font-extrabold flex items-center gap-2 cursor-not-allowed"
                    >
                      <Pill className="w-3.5 h-3.5" />
                      Select Condition to Proceed
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {handoffError && (
                  <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    {handoffError}
                  </p>
                )}

              </div>
              );
            })()}

          </section>

        </div>

      </main>

      {/* Create New Task Modal */}
      {showNewTaskModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Clinical Task / Session</h3>
                  <p className="text-[10px] text-slate-400">Date: {selectedTaskDate} &bull; Doctor: {doctorId}</p>
                </div>
              </div>
              <button
                onClick={() => setShowNewTaskModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Morning OPD Consultation"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Category</label>
                  <select
                    value={newTaskType}
                    onChange={(e) => setNewTaskType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:border-purple-600"
                  >
                    <option value="consultation">Consultation</option>
                    <option value="surgery">Surgery</option>
                    <option value="follow-up">Follow-up</option>
                    <option value="administrative">Administrative</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Priority</label>
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:border-purple-600"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={newTaskStartTime}
                    onChange={(e) => setNewTaskStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">End Time *</label>
                  <input
                    type="time"
                    required
                    value={newTaskEndTime}
                    onChange={(e) => setNewTaskEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Description (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Notes, clinic room number, or special instructions..."
                  value={newTaskDescription}
                  onChange={(e) => setNewTaskDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:border-purple-600 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewTaskModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTask}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-600/20 cursor-pointer disabled:opacity-50"
                >
                  {creatingTask ? "Saving..." : "Add to Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. DOCTOR LIVE AVAILABILITY ADJUST MODAL & ON-LOGIN PROMPT                */}
      {/* ========================================================================= */}
      {showAvailabilityModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-purple-950 p-6 text-white relative">
              <button
                onClick={() => {
                  setShowAvailabilityModal(false);
                  setIsInitialLoginPrompt(false);
                }}
                className="absolute top-5 right-5 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 mb-2">
                <span className={`text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${
                  isAvailable 
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/30" 
                    : "bg-purple-500/20 text-purple-200 border-purple-400/30"
                }`}>
                  {isInitialLoginPrompt ? "Doctor Login Check" : "Live Availability Control"}
                </span>
              </div>

              <h3 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-purple-400" />
                {isInitialLoginPrompt ? `Welcome, ${doctorName}!` : "Adjust Consultation Hours"}
              </h3>
              <p className="text-xs text-purple-200/80 mt-1 leading-relaxed">
                {isInitialLoginPrompt 
                  ? "Are you currently accepting patient appointments today? Adjust until what time you will be available for queue tokens."
                  : "Set or adjust your active window. Patients on the mobile app can only book queue numbers while you are live."}
              </p>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              
              {/* Online / Offline Selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Consultation Status
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIsAvailable(true)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                      isAvailable
                        ? "bg-emerald-50 border-emerald-300 text-emerald-950 shadow-sm ring-2 ring-emerald-500/30"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <div className={`p-2 rounded-xl ${isAvailable ? "bg-emerald-500 text-white shadow-xs" : "bg-slate-200 text-slate-500"}`}>
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold leading-tight">Accept Patients</div>
                      <div className="text-[10px] opacity-75">Online & Live</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAvailable(false)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                      !isAvailable
                        ? "bg-rose-50 border-rose-300 text-rose-950 shadow-sm ring-2 ring-rose-500/30"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <div className={`p-2 rounded-xl ${!isAvailable ? "bg-rose-500 text-white shadow-xs" : "bg-slate-200 text-slate-500"}`}>
                      <Power className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold leading-tight">Remain Offline</div>
                      <div className="text-[10px] opacity-75">Pause Bookings</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Working Window / Available Until (if Online is chosen) */}
              {isAvailable && (
                <div className="space-y-3 bg-purple-50/50 p-4 rounded-2xl border border-purple-100 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-purple-600" />
                      Available Until (Consultation End Time):
                    </label>
                    <span className="text-xs font-black text-purple-700 bg-purple-100 px-2 py-0.5 rounded-lg font-mono">
                      {availableUntilTime}
                    </span>
                  </div>

                  {/* 1-Click Quick Time Presets */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Quick Adjust Presets:
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setAvailableUntilTime(getOffsetTime(1, 0))}
                        className="py-1.5 px-2 bg-white hover:bg-purple-100 border border-slate-200 hover:border-purple-300 rounded-xl text-xs font-bold text-slate-700 hover:text-purple-700 transition-all cursor-pointer"
                      >
                        +1 Hour
                      </button>
                      <button
                        type="button"
                        onClick={() => setAvailableUntilTime(getOffsetTime(2, 0))}
                        className="py-1.5 px-2 bg-white hover:bg-purple-100 border border-slate-200 hover:border-purple-300 rounded-xl text-xs font-bold text-slate-700 hover:text-purple-700 transition-all cursor-pointer"
                      >
                        +2 Hours
                      </button>
                      <button
                        type="button"
                        onClick={() => setAvailableUntilTime(getOffsetTime(3, 0))}
                        className="py-1.5 px-2 bg-white hover:bg-purple-100 border border-slate-200 hover:border-purple-300 rounded-xl text-xs font-bold text-slate-700 hover:text-purple-700 transition-all cursor-pointer"
                      >
                        +3 Hours
                      </button>
                      <button
                        type="button"
                        onClick={() => setAvailableUntilTime("13:00")}
                        className="py-1.5 px-2 bg-white hover:bg-purple-100 border border-slate-200 hover:border-purple-300 rounded-xl text-xs font-bold text-slate-700 hover:text-purple-700 transition-all cursor-pointer"
                      >
                        Until 1:00 PM
                      </button>
                      <button
                        type="button"
                        onClick={() => setAvailableUntilTime("15:00")}
                        className="py-1.5 px-2 bg-white hover:bg-purple-100 border border-slate-200 hover:border-purple-300 rounded-xl text-xs font-bold text-slate-700 hover:text-purple-700 transition-all cursor-pointer"
                      >
                        Until 3:00 PM
                      </button>
                      <button
                        type="button"
                        onClick={() => setAvailableUntilTime("17:00")}
                        className="py-1.5 px-2 bg-white hover:bg-purple-100 border border-slate-200 hover:border-purple-300 rounded-xl text-xs font-bold text-slate-700 hover:text-purple-700 transition-all cursor-pointer"
                      >
                        Until 5:00 PM
                      </button>
                    </div>
                  </div>

                  {/* Or Manual Custom Time */}
                  <div className="pt-2 border-t border-purple-100 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-600">Custom Time Picker:</span>
                    <input
                      type="time"
                      value={availableUntilTime}
                      onChange={(e) => setAvailableUntilTime(e.target.value)}
                      className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-purple-600 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAvailabilityModal(false);
                    setIsInitialLoginPrompt(false);
                  }}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingAvailability}
                  onClick={() => handleUpdateAvailability(isAvailable, availableUntilTime)}
                  className={`flex-1 py-2.5 rounded-xl text-white text-xs font-extrabold shadow-md transition-all cursor-pointer disabled:opacity-50 ${
                    isAvailable
                      ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25"
                      : "bg-rose-600 hover:bg-rose-700 shadow-rose-600/25"
                  }`}
                >
                  {savingAvailability 
                    ? "Updating..." 
                    : isAvailable 
                      ? "Save & Go Live" 
                      : "Confirm Offline"}
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

      

    </div>
  );
}
