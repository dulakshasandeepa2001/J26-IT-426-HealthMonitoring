"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { useDoctor } from "@/features/doctor-dashboard/DoctorContext";
import PrescriptionHistory from "@/features/doctor-dashboard/PrescriptionHistory";
import { 
  User, 
  Mic, 
  MicOff, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Activity, 
  Users, 
  Sparkles,
  ChevronRight,
  HeartPulse,
  ClipboardList,
  Calendar,
  RefreshCw,
  X
} from "lucide-react";
<<<<<<< Updated upstream
=======
import { apiRequest, apiBaseUrl } from "@/lib/api";
import { openConsultationFromAppointment } from "@/features/prescription-intelligence/prescriptionApi";
>>>>>>> Stashed changes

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

<<<<<<< Updated upstream
export default function DoctorDashboard() {
  const {
    doctorId, queue, currentPatientIndex, setCurrentPatientIndex, currentPatient,
    isListening, setIsListening, transcript, setTranscript,
    setHistorySearch, setSelectedReceipt,
  } = useDoctor();
=======
interface PastMedication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

interface PastPrescription {
  id: string;
  date: string;
  doctor: string;
  clinic: string;
  diagnosis: string;
  medicines: PastMedication[];
  notes?: string;
  receiptNumber: string;
}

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
  pastPrescriptions: PastPrescription[];
}

const NOT_RECORDED = "Not recorded";

function ageText(age: number | null) {
  return age == null ? "Age not recorded" : `${age} Yrs`;
}

const SAMPLE_QUEUE: Patient[] = [
  {
    id: "PAT-101",
    token: "#01",
    name: "Kasun Perera",
    age: 34,
    gender: "Male",
    bloodGroup: "O+",
    allergies: ["Penicillin", "Aspirin"],
    location: "Colombo District (Western Province)",
    complaint: "High fever (>38.5°C), persistent dry cough, body aches for 3 days.",
    labHistory: ["FBC (Platelets: 165,000 /μL - Borderline)", "Dengue NS1 Antigen: Negative (Day 2)", "CRP: 18 mg/L"],
    time: "09:15 AM",
    pastPrescriptions: [
      {
        id: "RX-2026-881",
        receiptNumber: "REC-0881",
        date: "14 Aug 2026",
        doctor: "Dr. Nimal Silva",
        clinic: "MediTrack Outpatient Clinic",
        diagnosis: "Acute Bronchitis",
        medicines: [
          { name: "Azithromycin 500mg", dosage: "1 Tablet", frequency: "OD (Once daily)", duration: "3 Days" },
          { name: "Salbutamol Inhaler 100mcg", dosage: "2 Puffs", frequency: "PRN (When needed)", duration: "As required" },
          { name: "Cetirizine 10mg", dosage: "1 Tablet", frequency: "Nocte (At bedtime)", duration: "5 Days" }
        ],
        notes: "Advised chest X-ray if persistent coughing exceeds 10 days. Ensure oral rehydration."
      },
      {
        id: "RX-2026-412",
        receiptNumber: "REC-0412",
        date: "02 May 2026",
        doctor: "Dr. K. Perera",
        clinic: "General Medical OPD",
        diagnosis: "Viral Pharyngitis",
        medicines: [
          { name: "Paracetamol 500mg", dosage: "2 Tablets", frequency: "TDS (Every 8h)", duration: "3 Days" },
          { name: "Chlorpheniramine 4mg", dosage: "1 Tablet", frequency: "BD (Twice daily)", duration: "3 Days" }
        ],
        notes: "Warm saline gargle 3 times a day. Rest recommended."
      },
      {
        id: "RX-2026-105",
        receiptNumber: "REC-0105",
        date: "10 Jan 2026",
        doctor: "Dr. S. Jayasinghe",
        clinic: "ENT Specialized Unit",
        diagnosis: "Seasonal Allergic Rhinitis",
        medicines: [
          { name: "Montelukast 10mg", dosage: "1 Tablet", frequency: "Nocte", duration: "14 Days" },
          { name: "Fluticasone Nasal Spray", dosage: "1 Spray/nostril", frequency: "BD", duration: "1 Month" }
        ],
        notes: "Avoid dust allergens and air conditioner draft."
      }
    ]
  },
  {
    id: "PAT-102",
    token: "#02",
    name: "Nimali Fernando",
    age: 28,
    gender: "Female",
    bloodGroup: "A+",
    allergies: ["Sulfa Drugs"],
    location: "Gampaha (Western Province)",
    complaint: "Throbbing frontal headache, sinus pressure, nasal congestion.",
    labHistory: ["Past Blood Pressure: 118/76 mmHg", "No chronic conditions recorded"],
    time: "09:30 AM",
    pastPrescriptions: [
      {
        id: "RX-2026-620",
        receiptNumber: "REC-0620",
        date: "20 Jul 2026",
        doctor: "Dr. R. Silva",
        clinic: "MediTrack General Clinic",
        diagnosis: "Acute Frontal Sinusitis",
        medicines: [
          { name: "Amoxicillin-Clavulanate 625mg", dosage: "1 Tablet", frequency: "BD (Twice daily)", duration: "5 Days" },
          { name: "Pseudoephedrine 30mg", dosage: "1 Tablet", frequency: "TDS", duration: "4 Days" }
        ],
        notes: "Steam inhalation recommended twice daily."
      },
      {
        id: "RX-2026-190",
        receiptNumber: "REC-0190",
        date: "15 Feb 2026",
        doctor: "Dr. W.G. Dulaksha",
        clinic: "MediTrack Outpatient Clinic",
        diagnosis: "Tension Headache",
        medicines: [
          { name: "Paracetamol 500mg", dosage: "1-2 Tablets", frequency: "PRN (As needed)", duration: "3 Days" },
          { name: "Vitamin B-Complex", dosage: "1 Tablet", frequency: "OD", duration: "1 Month" }
        ],
        notes: "Improve sleep hygiene and reduce screen exposure."
      }
    ]
  },
  {
    id: "PAT-103",
    token: "#03",
    name: "Mohamed Rizwan",
    age: 52,
    gender: "Male",
    bloodGroup: "B+",
    allergies: ["None known"],
    location: "Kandy (Central Province)",
    complaint: "Routine Type-2 Diabetes follow up, mild peripheral numbness.",
    labHistory: ["HbA1c: 7.2% (Last month)", "FBS: 138 mg/dL", "Serum Creatinine: 1.0 mg/dL"],
    time: "09:45 AM",
    pastPrescriptions: [
      {
        id: "RX-2026-904",
        receiptNumber: "REC-0904",
        date: "28 Aug 2026",
        doctor: "Dr. C. Fernando",
        clinic: "Endocrine & Diabetes Care Center",
        diagnosis: "T2DM Regular Review",
        medicines: [
          { name: "Metformin 500mg", dosage: "1 Tablet", frequency: "BD (After meals)", duration: "3 Months" },
          { name: "Glimepiride 1mg", dosage: "1 Tablet", frequency: "Mane (Morning)", duration: "3 Months" }
        ],
        notes: "Strict dietary carbohydrate moderation. Fasting lipid profile due next visit."
      },
      {
        id: "RX-2026-550",
        receiptNumber: "REC-0550",
        date: "12 Jun 2026",
        doctor: "Dr. W.G. Dulaksha",
        clinic: "MediTrack OPD",
        diagnosis: "Diabetic Neuropathy Early Signs",
        medicines: [
          { name: "Pregabalin 50mg", dosage: "1 Capsule", frequency: "Nocte (Night)", duration: "1 Month" },
          { name: "Methylcobalamin 500mcg", dosage: "1 Tablet", frequency: "OD", duration: "1 Month" }
        ],
        notes: "Foot care examination performed. No active ulcers."
      }
    ]
  },
  {
    id: "PAT-104",
    token: "#04",
    name: "Anusha Kumari",
    age: 41,
    gender: "Female",
    bloodGroup: "AB+",
    allergies: ["Ibuprofen"],
    complaint: "Joint stiffness and knee inflammation, worsens in the morning.",
    labHistory: ["ESR: 32 mm/hr", "Uric Acid: 5.4 mg/dL"],
    time: "10:00 AM",
    pastPrescriptions: [
      {
        id: "RX-2026-912",
        receiptNumber: "REC-0912",
        date: "05 Sep 2026",
        doctor: "Dr. D. Liyanage",
        clinic: "Rheumatology & Joint Care",
        diagnosis: "Osteoarthritis (Bilateral Knees)",
        medicines: [
          { name: "Paracetamol 1000mg", dosage: "2 Tablets", frequency: "TDS PRN", duration: "7 Days" },
          { name: "Glucosamine Sulfate 1500mg", dosage: "1 Sachet", frequency: "OD with water", duration: "2 Months" },
          { name: "Topical Diclofenac Gel", dosage: "Apply thin layer", frequency: "TDS", duration: "1 Tube" }
        ],
        notes: "Avoid high-impact exercises. Daily gentle quadriceps stretches advised."
      },
      {
        id: "RX-2026-380",
        receiptNumber: "REC-0380",
        date: "18 Apr 2026",
        doctor: "Dr. Nimal Silva",
        clinic: "MediTrack General OPD",
        diagnosis: "Hyperuricemia Check",
        medicines: [
          { name: "Colchicine 0.5mg", dosage: "1 Tablet", frequency: "BD", duration: "3 Days" },
          { name: "Allopurinol 100mg", dosage: "1 Tablet", frequency: "OD", duration: "1 Month" }
        ],
        notes: "Increase water intake to at least 2.5 Liters daily. Reduce red meat."
      }
    ]
  }
];

export default function DoctorDashboard() {
  const router = useRouter();

  // Doctor session state
  const [doctorName, setDoctorName] = useState("Doctor");
  const [hospital, setHospital] = useState("MediTrack General Hospital");

  // Patient Queue & Active Patient State
  const [queue, setQueue] = useState<Patient[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [currentPatientIndex, setCurrentPatientIndex] = useState(0);
  const [isUsingDemoQueue, setIsUsingDemoQueue] = useState(false);
  const [queueStats, setQueueStats] = useState<{
    total: number;
    waiting: number;
    serving: number;
    completed: number;
    now_serving_token: string | null;
  }>({ total: 0, waiting: 0, serving: 0, completed: 0, now_serving_token: null });
  const [updatingQueueStatus, setUpdatingQueueStatus] = useState(false);
  const currentPatient = queue[currentPatientIndex] || null;

  // Search filter for past prescription history
  const [historySearch, setHistorySearch] = useState("");

  // Selected past receipt for detailed view modal
  const [selectedReceipt, setSelectedReceipt] = useState<PastPrescription | null>(null);

  // AI Voice Consultation & OpenAI Whisper ASR State
  const [isListening, setIsListening] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isWhisperTranscribing, setIsWhisperTranscribing] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const recordingTimerRef = React.useRef<any>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const speechRecognitionRef = React.useRef<any>(null);
  const capturedLiveTextRef = React.useRef<string>("");
  const [consultationLanguage, setConsultationLanguage] = useState<"si" | "en" | "auto">("si");

  const [transcript, setTranscript] = useState(
    "Doctor, the patient reports high fever, severe headache, and nausea for 3 days."
  );
  const [aiAnalysis, setAiAnalysis] = useState<any>(null);
  const [selectedCondition, setSelectedCondition] = useState<any>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffError, setHandoffError] = useState("");

  useEffect(() => { setHandoffError(""); }, [currentPatient?.appointmentId]);

  // Send the live-queue patient and this voice analysis to the Prescription Workspace.
  const proceedToPrescriptionWorkspace = async (diagnosis: unknown) => {
    if (handoffBusy) return;
    setHandoffError("");
    if (!currentPatient?.appointmentId) {
      setHandoffError("Select a patient from your live consultation queue first. Sample patients cannot be transferred.");
      return;
    }
    setHandoffBusy(true);
    try {
      const result = await openConsultationFromAppointment({
        appointment_id: currentPatient.appointmentId,
        analysis: aiAnalysis,
        selected_condition: diagnosis,
        language: consultationLanguage === "auto" ? "en" : consultationLanguage,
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
>>>>>>> Stashed changes

  // Sidebar tab switcher: Queue vs Tasks
  const [sidebarTab, setSidebarTab] = useState<"queue" | "tasks">("queue");

  // Doctor Tasks state (get_tasks)
<<<<<<< Updated upstream
=======
  // Empty until the logged-in session is read, so no request is sent for another doctor.
  const [doctorId, setDoctorId] = useState("");
>>>>>>> Stashed changes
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

  // Core getTasks function to retrieve scheduled tasks from backend /get-tasks/
  const getTasks = useCallback(async (customDate?: string, customDocId?: string) => {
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
  }, [selectedTaskDate, doctorId]);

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
    if (!confirm("Are you sure you want to remove this scheduled session?")) return;
    try {
      await apiRequest(`/delete-task/${taskId}/`, { method: "DELETE" });
      await getTasks(selectedTaskDate);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete task";
      alert("Error deleting task: " + msg);
    }
  };

<<<<<<< Updated upstream
  // Keep the existing schedule API synchronized with the doctor and chosen date.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Fetching the schedule is synchronization with the existing backend.
    void getTasks();
  }, [getTasks]);
=======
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
        const mappedQueue: Patient[] = data.queue.map((item: any) => ({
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
          pastPrescriptions: [],
        }));
        setQueue(mappedQueue);
        setIsUsingDemoQueue(false);
        if (data.stats) {
          setQueueStats(data.stats);
        }
        const servingIdx = mappedQueue.findIndex((p: Patient) => p.status === "serving");
        if (servingIdx !== -1) {
          setCurrentPatientIndex(servingIdx);
        } else {
          const firstWaiting = mappedQueue.findIndex((p: Patient) => p.status === "booked");
          if (firstWaiting !== -1) {
            setCurrentPatientIndex(firstWaiting);
          } else {
            setCurrentPatientIndex(0);
          }
        }
      } else {
        setQueue([]);
        setIsUsingDemoQueue(false);
        setQueueStats({ total: 0, waiting: 0, serving: 0, completed: 0, now_serving_token: null });
      }
    } catch (e) {
      console.warn("Failed to load doctor queue:", e);
    } finally {
      setQueueLoading(false);
    }
  };

  // Call / Serve Patient
  const handleCallPatient = async (targetPatient?: Patient) => {
    const p = targetPatient || queue[currentPatientIndex];
    if (!p) return;
    setUpdatingQueueStatus(true);
    try {
      if (p.appointmentId) {
        await apiRequest("/api/appointments/update-status/", {
          method: "POST",
          body: JSON.stringify({
            appointment_id: p.appointmentId,
            status: "serving",
          }),
        });
        await fetchDoctorQueue();
      } else {
        // Demo queue mode
        setQueue((prev) =>
          prev.map((item, idx) => (idx === currentPatientIndex ? { ...item, status: "serving" } : item))
        );
      }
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
    if (!p) return;
    setUpdatingQueueStatus(true);
    try {
      if (p.appointmentId) {
        await apiRequest("/api/appointments/update-status/", {
          method: "POST",
          body: JSON.stringify({
            appointment_id: p.appointmentId,
            status: "completed",
          }),
        });
        await fetchDoctorQueue();
      } else {
        // Demo queue mode
        setQueue((prev) =>
          prev.map((item, idx) => (idx === currentPatientIndex ? { ...item, status: "completed" } : item))
        );
        handleNextPatient();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to complete consultation";
      alert("Error: " + msg);
    } finally {
      setUpdatingQueueStatus(false);
    }
  };

  // Initialize doctor session
  useEffect(() => {
    let currentDocId = "DOC-0001";
    const stored = localStorage.getItem("meditrack_user");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed.username) {
          const raw = parsed.username.replace(/^dr[._\s]*/i, "");
          const cleanName = raw.charAt(0).toUpperCase() + raw.slice(1);
          setDoctorName(`Dr. ${cleanName}`);
        }
        if (parsed.doctorID) {
          currentDocId = parsed.doctorID;
        }
      } catch (e) {
        // use default
      }
    }
    setDoctorId(currentDocId);
    getTasks(selectedTaskDate, currentDocId);
    getDoctorAvailability(currentDocId);
    fetchDoctorQueue(currentDocId, selectedTaskDate);
  }, []);

  // Reload tasks & queue when selectedTaskDate changes
  useEffect(() => {
    // On first mount the session effect above does the initial load; skip it here.
    if (selectedTaskDate && doctorId) {
      getTasks(selectedTaskDate);
      fetchDoctorQueue(doctorId, selectedTaskDate);
    }
  }, [selectedTaskDate]);

  // Handle Logout
  const handleLogout = () => {
    localStorage.removeItem("meditrack_user");
    router.push("/login");
  };
>>>>>>> Stashed changes

  // Next Patient Action
  const handleNextPatient = () => {
    if (currentPatientIndex < queue.length - 1) {
      setCurrentPatientIndex((prev) => prev + 1);
      setIsListening(false);
      setTranscript("Listening for patient consultation notes...");
      setHistorySearch("");
      setSelectedReceipt(null);
    } else {
      alert("All queued patients for this session have been completed!");
    }
  };

  // Toggle Voice Recording
  const toggleListening = () => {
    if (!isListening) {
      setIsListening(true);
      setTranscript(
        "Voice input active: Doctor discussing symptom severity, duration of chills, and evaluating breathing rate..."
      );
    } else {
      setIsListening(false);
    }
  };


  return (
    <div className="flex flex-1 flex-col text-slate-900">
      
      <div className="mx-auto w-full max-w-[1700px] px-4 pt-6 sm:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight">Doctor Dashboard</h1>
        <p className="mt-1 text-xs text-slate-500">Patient details, consultation notes, prescription history and clinical schedule.</p>
        <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <strong>Sample patient overview.</strong> Queue, patient details, notes and past prescriptions use the illustrative data. Voice input is a simulation. The schedule uses the existing backend.
        </p>
      </div>

      {/* ========================================================================= */}
      {/* MAIN BODY: 3 COLUMNS                                                      */}
      {/* Column 1 (3/12): Live Consultation Queue                                  */}
      {/* Column 2 (5/12): Current Patient & Central Voice Mic                      */}
      {/* Column 3 (4/12): Patient Reception & Past Prescription History (Right)   */}
      {/* ========================================================================= */}
      <main className="flex-grow max-w-[1700px] w-full mx-auto p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-12 gap-6">

        {/* ======================================================================= */}
        {/* ======================================================================= */}
        {/* COLUMN 1: "Next Patient" Queue OR Doctor Scheduled Tasks (get_tasks)    */}
        {/* ======================================================================= */}
        <div className="xl:col-span-1 2xl:col-span-3 space-y-4">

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
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Live Consultation Queue</span>
                <span className="text-xs font-bold bg-purple-50 text-purple-700 px-2.5 py-0.5 rounded-full border border-purple-200">
                  {currentPatientIndex + 1} of {queue.length}
                </span>
              </div>

              {/* BIG NEXT PATIENT BUTTON */}
              <button
                onClick={handleNextPatient}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold text-sm shadow-lg shadow-purple-600/25 hover:shadow-purple-600/40 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Next Patient</span>
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Waiting Queue List */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Queue Timeline</div>
                
                <div className="space-y-2 max-h-[550px] overflow-y-auto pr-1">
                  {queue.map((p, idx) => {
                    const isActive = idx === currentPatientIndex;
                    const isCompleted = idx < currentPatientIndex;

                    return (
                      <button
                        type="button"
                        aria-label={`Select sample patient ${p.name}`}
                        key={p.id}
                        onClick={() => {
                          setCurrentPatientIndex(idx);
                          setSelectedReceipt(null);
                        }}
                        className={`p-3 rounded-2xl border transition-all cursor-pointer flex w-full items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 ${
                          isActive
                            ? "bg-purple-50/80 border-purple-300 shadow-sm"
                            : isCompleted
                              ? "bg-slate-50/80 border-slate-200 opacity-60"
                              : "bg-white border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`text-xs font-black px-2 py-1 rounded-xl ${
                            isActive
<<<<<<< Updated upstream
                              ? "bg-purple-600 text-white shadow-sm"
                              : isCompleted
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-100 text-slate-700"
                          }`}>
                            {p.token}
                          </span>
                          <div>
                            <h4 className="text-xs font-bold text-slate-900 leading-snug">{p.name}</h4>
                            <span className="text-[10px] text-slate-500">{p.age} Yrs &bull; {p.gender}</span>
=======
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
>>>>>>> Stashed changes
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {p.time}
                          </span>
                          {isActive && (
                            <span className="text-[9px] font-bold text-purple-700 uppercase tracking-wide">
                              Consulting
                            </span>
                          )}
                          {isCompleted && (
                            <span className="text-[9px] font-bold text-emerald-600 flex items-center gap-0.5 justify-end">
                              <CheckCircle2 className="w-3 h-3" /> Done
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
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
                  aria-label="Schedule date"
                  value={selectedTaskDate}
                  onChange={(e) => setSelectedTaskDate(e.target.value)}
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
                    }[task.priority.toLowerCase()] || "bg-slate-100 text-slate-700";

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

        </div>

        {/* ======================================================================= */}
        {/* COLUMN 2: Current Patient Details + Central Voice Mic (5 / 12 Cols)     */}
        {/* ======================================================================= */}
        <div className="xl:col-span-1 2xl:col-span-5 space-y-6">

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
                        <span className="text-[11px] font-mono text-slate-500 font-semibold">
                          ID: {currentPatient.id}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-medium mt-1">
                        <span><strong>Age:</strong> {currentPatient.age == null ? NOT_RECORDED : `${currentPatient.age} Yrs`}</span>
                        <span className="text-slate-300">&bull;</span>
                        <span><strong>Gender:</strong> {currentPatient.gender}</span>
                        <span className="text-slate-300">&bull;</span>
                        <span><strong>Blood Group:</strong> <strong className="text-purple-700">{currentPatient.bloodGroup}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Allergy Badges */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Allergies:</span>
                    {currentPatient.allergies.length === 0 && (
                      <span className="text-[11px] font-semibold text-slate-500">
                        Not recorded — review in the Prescription Workspace
                      </span>
                    )}
                    {currentPatient.allergies.map((allergy, i) => (
                      <span key={i} className="text-[11px] bg-rose-50 text-rose-700 border border-rose-200 font-bold px-2.5 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
                        <AlertCircle className="w-3 h-3 text-rose-600" />
                        {allergy}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Complaint & Lab Details / History Row */}
                <div className="space-y-3 pt-1">
                  
                  {/* Chief Complaint */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                    <div className="text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center gap-1.5">
                      <HeartPulse className="w-3.5 h-3.5 text-purple-600" />
                      <span>Chief Consultation Complaint</span>
                    </div>
                    <p className="text-xs text-slate-800 font-medium leading-relaxed">
                      {currentPatient.complaint}
                    </p>
                  </div>

                  {/* Lab Details / History */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                    <div className="text-[11px] font-bold text-slate-500 uppercase mb-1 flex items-center gap-1.5">
                      <ClipboardList className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Lab Details & Clinical History</span>
                    </div>
                    <ul className="text-xs text-slate-700 space-y-1 font-medium">
                      {currentPatient.labHistory.map((item, idx) => (
                        <li key={idx} className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                </div>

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
            <p className="text-xs text-slate-500 max-w-md mb-6">
              Click the microphone to record clinical dialogue. AI automatically captures symptoms and medication requests.
            </p>

            {/* Central Animated Mic Button */}
            <div className="relative mb-6">
              {isListening && (
                <>
                  <div className="absolute -inset-4 rounded-full bg-purple-500/20 animate-ping" />
                  <div className="absolute -inset-8 rounded-full bg-purple-500/10 animate-pulse" />
                </>
              )}

              <button
                onClick={toggleListening}
                className={`relative w-24 h-24 rounded-full flex flex-col items-center justify-center transition-all duration-300 shadow-xl cursor-pointer ${
                  isListening
                    ? "bg-purple-600 text-white shadow-purple-600/40 scale-105"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-2 border-slate-300 hover:border-purple-400"
                }`}
              >
                {isListening ? (
                  <>
                    <Mic className="w-9 h-9 animate-bounce" />
                    <span className="text-[10px] font-bold mt-1">Listening...</span>
                  </>
                ) : (
                  <>
                    <MicOff className="w-8 h-8 text-slate-500" />
                    <span className="text-[10px] font-bold text-slate-500 mt-1">Start Voice</span>
                  </>
                )}
              </button>
            </div>

            {/* Live Real-time Transcript Area */}
            <div className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-purple-600" />
                  Real-Time Clinical Transcript
                </span>
                {isListening && (
                  <span className="flex items-center gap-1.5 text-[10px] text-purple-700 font-bold bg-purple-100 px-2 py-0.5 rounded-full">
                    <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping"></span>
                    Capturing Audio
                  </span>
                )}
              </div>
              <textarea
                aria-label="Consultation notes"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                rows={2}
                className="w-full bg-transparent border-none text-xs text-slate-800 focus:outline-none resize-none font-medium leading-relaxed"
                placeholder="Doctor consultation notes will appear here in real time..."
              />
            </div>

<<<<<<< Updated upstream
=======
            {/* AI DIAGNOSTIC & CLINICAL INTELLIGENCE RESULTS CARD */}
            {aiAnalysis && (() => {
              const activeDiagnosis = selectedCondition || aiAnalysis.primary_diagnosis;
              const isValidCondition = activeDiagnosis &&
                activeDiagnosis.condition_code !== "NO_SPEECH_DETECTED" &&
                activeDiagnosis.condition_code !== "UNCLASSIFIED_OUT_OF_SCOPE";

              return (
              <div className="w-full mt-4 bg-gradient-to-br from-purple-50/90 via-white to-indigo-50/90 border border-purple-200 rounded-3xl p-5 text-left shadow-md space-y-4 animate-in fade-in slide-in-from-top-3 duration-300">
                
                {/* 1. TOP SECTION: Potential Clinical Conditions (Candidate Cards at the Very Top) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-purple-100">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-purple-600 bg-purple-100/80 px-2.5 py-0.5 rounded-full">
                        Potential Clinical Conditions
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

                  {/* Candidate Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* Primary Prediction Card */}
                    {aiAnalysis.primary_diagnosis && (
                      <button
                        type="button"
                        onClick={() => setSelectedCondition(aiAnalysis.primary_diagnosis)}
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
                            AI Top Match
                          </span>
                          <span className="text-xs font-black">
                            {Math.round((aiAnalysis.primary_diagnosis.confidence || 0) * 100)}%
                          </span>
                        </div>
                        <p className="font-extrabold text-sm mt-1.5 leading-snug">{aiAnalysis.primary_diagnosis.condition_label}</p>
                        <span className="text-[10px] opacity-80 block mt-1">
                          ICD-10: {aiAnalysis.primary_diagnosis.icd_10_code || "R69"} &bull; {aiAnalysis.primary_diagnosis.severity_level || "Standard"}
                        </span>
                      </button>
                    )}

                    {/* Differential Candidate Cards */}
                    {aiAnalysis.differential_diagnoses?.map((diff: any, idx: number) => (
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
                          <span className="text-xs font-black">
                            {Math.round((diff.confidence || 0) * 100)}%
                          </span>
                        </div>
                        <p className="font-extrabold text-sm mt-1.5 leading-snug">{diff.condition_label}</p>
                        <span className="text-[10px] opacity-80 block mt-1">
                          ICD-10: {diff.icd_10_code || "R69"}
                        </span>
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
                    {aiAnalysis.extracted_symptoms?.length > 0 ? (
                      aiAnalysis.extracted_symptoms.map((sym: any, idx: number) => (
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
                {aiAnalysis.negated_symptoms_excluded?.length > 0 && (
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
                {aiAnalysis.doctor_questions?.length > 0 && (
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
                {aiAnalysis.clinical_dialogue_turns?.length > 0 && (
                  <div className="pt-2 border-t border-purple-100/70 space-y-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-purple-600" />
                      Doctor vs Patient Dialogue Breakdown:
                    </span>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {aiAnalysis.clinical_dialogue_turns.map((turn: any, idx: number) => (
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
                {aiAnalysis.extracted_clinical_notes?.patient_reported_allergies?.length > 0 && (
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
                {aiAnalysis.recommended_precautions?.length > 0 && (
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

                {/* 8. 1-Click Action Button: Send to Component 3 Prescription Workspace */}
                <div className="pt-3 border-t border-purple-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">
                      {isValidCondition
                        ? `Ready for Prescription Decision Support (${activeDiagnosis?.condition_label})`
                        : "Diagnosis Selection Required"}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {isValidCondition
                        ? "Transfers confirmed diagnosis, patient symptoms, and allergies to Component 3"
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

>>>>>>> Stashed changes
          </section>

        </div>

        {/* ======================================================================= */}
        {/* COLUMN 3 (RIGHT): PATIENT PAST PRESCRIPTION & RECEPTION HISTORY (4/12) */}
        {/* ======================================================================= */}
        <div className="xl:col-span-2 2xl:col-span-4 space-y-4">
          
          <PrescriptionHistory />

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
                aria-label="Close new task form"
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


    </div>
  );
}
