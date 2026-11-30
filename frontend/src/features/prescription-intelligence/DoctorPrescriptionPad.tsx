"use client";

import React, { useState, useMemo, useCallback, useSyncExternalStore } from "react";
import { 
  FileText, Plus, Trash2, CheckCircle2, AlertTriangle,
  Sparkles, RefreshCw, ShieldAlert, Stethoscope, Clock, Calendar
} from "lucide-react";
import type { usePrescription } from "./usePrescription";
import { conditionLabel } from "./analysisData";
import type { OverrideRecord, ScreeningResult } from "./SmartMedicineRanker";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { issuePrescription, withdrawPrescription } from "./prescriptionApi";

export interface PrescribedMedicine {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  isAiSuggested?: boolean;
  /** Formulary id when added from the safety-screened ranking. */
  formularyId?: string | null;
  /** Screening outcome when added, with the warnings the doctor accepted. */
  safety?: { status: ScreeningResult["status"]; notes: string[] };
  /** A blocked medicine added anyway: the doctor's written reason (allergy blocks are never overridable). */
  override?: OverrideRecord;
}

export interface PrescriptionRecord {
  consultationId: string;
  patientId: number;
  patientName: string;
  patientAge: string;
  doctorName: string;
  hospital: string;
  diagnosis: string;
  date: string;
  medicines: PrescribedMedicine[];
  advice: string;
  redFlags: string[];
  status: "draft" | "approved" | "rejected";
  approvedAt?: string;
  /** Why the doctor rejected the whole prescription. */
  rejection?: { reason: string; at: string };
}

// Helper to detect if a prescribed medicine conflicts with known patient allergies
function getPrescriptionAllergyWarning(medName: string, patientAllergies: string[]): string | null {
  if (!medName || !patientAllergies || patientAllergies.length === 0) return null;
  const nameLower = medName.toLowerCase();
  
  const synonyms: Record<string, string[]> = {
    paracetamol: ["paracetamol", "acetaminophen", "panadol", "tylenol", "calpol"],
    aspirin: ["aspirin", "acetylsalicylic", "nsaid", "nsaids", "disprin"],
    ibuprofen: ["ibuprofen", "nsaid", "nsaids", "brufen", "advil"],
    nsaid: ["aspirin", "ibuprofen", "diclofenac", "naproxen", "nsaid", "nsaids"],
    penicillin: ["penicillin", "amoxicillin", "ampicillin", "augmentin"],
    sulfa: ["sulfa", "sulfonamide", "bactrim", "cotrimoxazole"],
    oseltamivir: ["oseltamivir", "tamiflu"],
    acyclovir: ["acyclovir", "aciclovir", "zovirax"]
  };

  for (const allergy of patientAllergies) {
    if (!allergy) continue;
    const alLower = String(allergy).toLowerCase();
    const words = alLower.replace(/[^a-z0-9]/g, " ").split(/\s+/).filter(w => w.length > 2);
    for (const w of words) {
      if (nameLower.includes(w)) {
        return `Matches patient allergy: "${allergy}"`;
      }
      if (synonyms[w]) {
        for (const syn of synonyms[w]) {
          if (nameLower.includes(syn)) {
            return `Potential cross-reaction with patient allergy: "${allergy}" (${syn})`;
          }
        }
      }
    }
  }
  return null;
}

export const REJECT_REASON_MIN = 10;
const DEFAULT_ADVICE ="Adequate rest, drink 2-3L fluids daily. Return for urgent evaluation if warning signs appear.";
interface PadDraft {
  key: string | null;
  medicines: PrescribedMedicine[];
  advice: string;
  status: "draft" | "approved" | "rejected";
  approvedAt: string | null;
  rejection: { reason: string; at: string } | null;
}

/** The saved pad for a visit, or an empty draft. The pad never starts with automatic medicines. */
function loadPad(key: string | null): PadDraft {
  const empty: PadDraft = { key, medicines: [], advice: DEFAULT_ADVICE, status: "draft", approvedAt: null, rejection: null };
  if (!key) return empty;
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return empty;
    const parsed: PrescriptionRecord = JSON.parse(saved);
    return { key, medicines: parsed.medicines || [], advice: parsed.advice || "", status: parsed.status || "draft",
      approvedAt: parsed.approvedAt || null, rejection: parsed.status === "rejected" ? parsed.rejection ?? null : null };
  } catch {
    return empty;
  }
}

function subscribeStoredUser(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}
function readStoredUser() {
  return localStorage.getItem("meditrack_user");
}
function doctorInfoFrom(stored: string | null) {
  const info = { name: "Doctor", qualifications: "Not recorded", hospital: "Not recorded", regNo: "Not recorded" };
  if (!stored) return info;
  try {
    const u = JSON.parse(stored);
    const rawName = String(u.display_name || u.username || "").replace(/^dr[._\s]*/i, "");
    return {
      name: rawName ? `Dr. ${rawName.charAt(0).toUpperCase()}${rawName.slice(1)}` : "Doctor",
      qualifications: u.designation || u.degrees || info.qualifications,
      hospital: u.working_hospital || u.assigned_area || info.hospital,
      regNo: u.slmc_reg_no || u.license_id || info.regNo,
    };
  } catch {
    return info;
  }
}

export function usePrescriptionPadState(rx: ReturnType<typeof usePrescription>) {
  const visit = rx.activeConsultation;
  const patient = rx.activePatient;
  const analysis = rx.activeAnalysis;

  // Storage key for persistence
  const storageKey = visit ? `meditrack_rx_pad_${visit.id}` : null;

  // Active diagnosis context
  const activeDiagnosis = useMemo(() => {
    if (rx.diagnosisContext.trim()) return rx.diagnosisContext.trim();
    if (rx.diagnoses[0]?.condition_label) return rx.diagnoses[0].condition_label;
    const raw = analysis?.payload as Record<string, unknown> | undefined;
    const member1 = raw?.member1 as Record<string, unknown> | undefined;
    const body = (member1?.raw_output as Record<string, unknown> | undefined)?.payload as Record<string, unknown> | undefined;
    const diag = body?.primary_diagnosis as Record<string, unknown> | undefined;
    if (typeof diag?.condition_label === "string") return diag.condition_label;
    if (typeof diag?.condition_code === "string") return conditionLabel(diag.condition_code);
    return "Clinical Consultation";
  }, [rx.diagnosisContext, rx.diagnoses, analysis]);

  // Extract red flags if present in analysis
  const redFlags = useMemo(() => {
    const raw = analysis?.payload as Record<string, unknown> | undefined;
    const sev = raw?.severity as Record<string, unknown> | undefined;
    if (Array.isArray(sev?.red_flags)) return (sev.red_flags as string[]).filter(Boolean);
    return [];
  }, [analysis]);

  // Doctor session details: only values from the signed-in doctor's saved session;
  // missing details stay "Not recorded". Read as an external store (no state copy).
  const storedUser = useSyncExternalStore(subscribeStoredUser, readStoredUser, () => null);
  const doctorInfo = useMemo(() => doctorInfoFrom(storedUser), [storedUser]);

  // Prescription state, tagged with the visit it belongs to. A different visit reads its own
  // saved pad (or starts empty) instead of copying storage into state in an effect.
  const loadedPad = useMemo(() => loadPad(storageKey), [storageKey]);
  const [padDraft, setPadDraft] = useState<PadDraft>(() => loadPad(null));
  const currentPad = padDraft.key === storageKey ? padDraft : loadedPad;
  const { medicines, advice, status, approvedAt, rejection } = currentPad;
  const updatePad = useCallback((patch: Partial<Omit<PadDraft, "key">>) => {
    setPadDraft((prev) => ({ ...(prev.key === storageKey ? prev : loadedPad), ...patch, key: storageKey }));
  }, [storageKey, loadedPad]);
  const setMedicines = (value: PrescribedMedicine[]) => updatePad({ medicines: value });
  const setAdvice = (value: string) => updatePad({ advice: value });
  const setStatus = (value: PadDraft["status"]) => updatePad({ status: value });
  const setApprovedAt = (value: string | null) => updatePad({ approvedAt: value });

  // Save changes to storage
  const persist = useCallback((
    newMedicines: PrescribedMedicine[], 
    newAdvice: string, 
    newStatus: "draft" | "approved" | "rejected",
    approvedTime?: string | null,
    newRejection?: { reason: string; at: string } | null
  ) => {
    if (!storageKey || !visit || !patient) return;
    const record: PrescriptionRecord = {
      consultationId: visit.id,
      patientId: patient.id,
      patientName: patient.display_name || `Patient #${patient.id}`,
      patientAge: patient.age_years != null ? `${patient.age_years} Years` : "Age not recorded",
      doctorName: doctorInfo.name,
      hospital: doctorInfo.hospital,
      diagnosis: activeDiagnosis,
      date: new Date().toLocaleDateString(undefined, { dateStyle: "medium" }),
      medicines: newMedicines,
      advice: newAdvice,
      redFlags,
      status: newStatus,
      approvedAt: approvedTime ?? undefined,
      ...(newStatus === "rejected" && newRejection ? { rejection: newRejection } : {}),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(record));
    } catch {
      // ignore
    }
  }, [storageKey, visit, patient, doctorInfo, activeDiagnosis, redFlags]);

  // Edit medicine field
  const updateMedicine = (id: string, field: keyof PrescribedMedicine, val: string) => {
    if (status !== "draft") return;
    const updated = medicines.map((m) => m.id === id ? { ...m, [field]: val } : m);
    setMedicines(updated);
    persist(updated, advice, status);
  };

  // Add new blank medicine
  const addMedicine = () => {
    if (status !== "draft") return;
    const newMed: PrescribedMedicine = {
      id: "med-" + Date.now(),
      name: "",
      dosage: "",
      frequency: "TDS (3 times daily)",
      duration: "5 Days",
      instructions: "Take after meals with water.",
      isAiSuggested: false
    };
    const updated = [...medicines, newMed];
    setMedicines(updated);
    persist(updated, advice, status);
  };

  // Remove medicine
  const removeMedicine = (id: string) => {
    if (status !== "draft") return;
    const updated = medicines.filter((m) => m.id !== id);
    setMedicines(updated);
    persist(updated, advice, status);
  };

  // Add one safety-screened medicine with its calculated dose. Blocked ones need an override record,
  // and an allergy block never reaches here (the ranking offers no override for it).
  const handleAddScreened = (result: ScreeningResult, override?: OverrideRecord) => {
    if (status !== "draft") return;
    if (result.status === "blocked" && (!override || !result.overridable)) return;
    const entry = result.pad_entry;
    const newMed: PrescribedMedicine = {
      id: "med-" + Date.now() + "-" + Math.random().toString(36).substring(2, 6),
      name: result.name,
      dosage: entry?.dosage ?? "",
      frequency: entry?.frequency ?? "",
      duration: entry?.duration ?? "",
      instructions: entry?.instructions ?? "",
      isAiSuggested: true,
      formularyId: result.medicine,
      safety: {
        status: result.status,
        notes: result.findings.filter((f) => f.severity === "warning" || f.severity === "block").map((f) => f.message),
      },
      ...(override ? { override } : {}),
    };
    const updated = [...medicines, newMed];
    setMedicines(updated);
    persist(updated, advice, status);
  };

  // Take a ranked medicine off the pad again (the same match the ranking uses to show "On the prescription").
  const handleRemoveScreened = (result: ScreeningResult) => {
    if (status !== "draft") return;
    const updated = medicines.filter((m) => {
      if (result.medicine && m.formularyId === result.medicine) return false;
      const n = m.name.toLowerCase();
      return !(n.includes(result.name.toLowerCase()) || (!!result.medicine && n.includes(result.medicine.replace(/_/g, " "))));
    });
    setMedicines(updated);
    persist(updated, advice, status);
  };

  // Approving sends the prescription to the patient's portal (the doctor no longer prints it).
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const handleApprove = async () => {
    if (!visit || status !== "draft" || sending) return;
    const named = medicines.filter((m) => m.name.trim());
    if (named.length === 0) { setSendError("Add at least one medicine with a name."); return; }
    setSending(true);
    setSendError("");
    try {
      const issued = await issuePrescription(visit.id, {
        medicines: named.map(({ name, dosage, frequency, duration, instructions }) => ({
          name: name.trim(), dosage: dosage ?? "", frequency: frequency ?? "", duration: duration ?? "", instructions: instructions ?? "",
        })),
        advice,
      });
      setStatus("approved");
      setApprovedAt(issued.issued_at);
      persist(medicines, advice, "approved", issued.issued_at);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Could not send the prescription to the patient. Try again.");
    } finally {
      setSending(false);
    }
  };

  // Reject the whole prescription, with the doctor's reason. Nothing is prescribed.
  const handleReject = (reason: string) => {
    const text = reason.trim();
    if (status !== "draft" || text.length < REJECT_REASON_MIN) return;
    const record = { reason: text, at: new Date().toISOString() };
    updatePad({ status: "rejected", approvedAt: null, rejection: record });
    persist(medicines, advice, "rejected", null, record);
  };

  // Edit again after an approval or a rejection. An approved one is taken back from the patient first.
  const handleRejectOrUnlock = async () => {
    if (!visit || sending) return;
    if (status === "approved") {
      setSending(true);
      setSendError("");
      try {
        await withdrawPrescription(visit.id);
      } catch (err) {
        setSendError(err instanceof Error ? err.message : "Could not take the prescription back from the patient. Try again.");
        setSending(false);
        return;
      }
      setSending(false);
    }
    updatePad({ status: "draft", approvedAt: null, rejection: null });
    persist(medicines, advice, "draft", null);
  };

  return {
    visit,
    patient,
    analysis,
    activeDiagnosis,
    redFlags,
    doctorInfo,
    medicines,
    setMedicines,
    advice,
    setAdvice,
    status,
    setStatus,
    approvedAt,
    setApprovedAt,
    rejection,
    persist,
    updateMedicine,
    addMedicine,
    removeMedicine,
    handleAddScreened,
    handleRemoveScreened,
    handleApprove,
    handleReject,
    handleRejectOrUnlock,
    sending,
    sendError,
  };
}

export function DoctorPrescriptionPad({ 
  rx, 
  padState: externalPadState 
}: { 
  rx: ReturnType<typeof usePrescription>; 
  padState?: ReturnType<typeof usePrescriptionPadState>;
}) {
  const internalPadState = usePrescriptionPadState(rx);
  const pad = externalPadState || internalPadState;

  const {
    visit,
    patient,
    activeDiagnosis,
    redFlags,
    doctorInfo,
    medicines,
    advice,
    setAdvice,
    status,
    approvedAt,
    persist,
    updateMedicine,
    addMedicine,
    removeMedicine,
    handleRejectOrUnlock,
    sending,
    sendError,
  } = pad;

  if (!visit || !patient) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        <Stethoscope className="mx-auto mb-2 h-6 w-6 text-slate-400" />
        Open a patient from your live queue in the Consultation Room to use the Prescription Pad.
      </div>
    );
  }

  return (
    <div className="relative mt-8 space-y-6">
      {/* ── Top Bar with Actions ── */}
      {/* Summary of the prescription; approval is the main button in the step bar below. */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-purple-50 via-indigo-50/60 to-white px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/20">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="flex flex-wrap items-center gap-2 text-base font-black tracking-tight text-slate-900">
                Prescription
                {status === "approved" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Approved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                    <Clock className="h-3 w-3" aria-hidden="true" /> Draft
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-500">
                {status === "approved"
                  ? `Approved${approvedAt ? ` at ${new Date(approvedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""} and sent to the patient's portal, where they can download it.`
                  : "Check each dose and instruction, then press Approve Prescription below."}
              </p>
            </div>
          </div>
          {status === "approved" && (
            <div className="flex items-center gap-2">
              {/* Status only (not a button): the prescription is already in the patient's portal. */}
              <span role="status" className="inline-flex cursor-default select-none items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Sent to the patient
              </span>
              <button type="button" disabled={sending} onClick={async () => {
                const ok = await confirmAction({
                  title: "Revise this prescription?",
                  message: "It will be taken back from the patient until you approve it again.",
                  confirmLabel: "Revise",
                  kind: "warning",
                });
                if (ok) await handleRejectOrUnlock();
              }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50">
                <RefreshCw className={`h-3.5 w-3.5 ${sending ? "animate-spin" : ""}`} aria-hidden="true" /> Revise
              </button>
            </div>
          )}
        </div>
        {sendError && (
          <p role="alert" className="border-t border-rose-100 bg-rose-50 px-5 py-2.5 text-xs font-semibold text-rose-700">{sendError}</p>
        )}
        <dl className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
          {[
            { label: "Patient", value: patient.display_name || patient.username },
            { label: "Age", value: patient.age_years != null ? `${patient.age_years} years` : "Not recorded" },
            { label: "Diagnosis", value: activeDiagnosis },
            { label: "Medicines", value: `${medicines.length} on the prescription` },
          ].map(({ label, value }) => (
            <div key={label} className="min-w-0 bg-white px-5 py-3">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
              <dd className="truncate text-sm font-bold text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* ── Realistic Prescription Sheet (Printed / Visual) ── */}
      <div 
        id="doctor-prescription-sheet" 
        className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-8 sm:p-12 shadow-xl print:border-none print:shadow-none print:p-0 print:m-0"
      >
        {/* Prescription Letterhead Header */}
        <div className="flex flex-col justify-between border-b-2 border-purple-900/20 pb-6 sm:flex-row sm:items-start gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-700 text-white font-extrabold text-sm shadow">
                M
              </span>
              <h1 className="text-xl font-black tracking-tight text-slate-900">
                MediTrack Healthcare
              </h1>
            </div>
            <p className="text-xs font-bold text-purple-900">{doctorInfo.name}</p>
            <p className="text-[11px] text-slate-500">{doctorInfo.qualifications}</p>
            <p className="text-[11px] text-slate-500">{doctorInfo.hospital}</p>
            <p className="text-[10px] font-semibold text-slate-400">Reg No: {doctorInfo.regNo}</p>
          </div>

          <div className="sm:text-right space-y-1 text-xs">
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-purple-50 px-3 py-1 font-semibold text-purple-900 border border-purple-100">
              <Calendar className="h-3.5 w-3.5 text-purple-600" />
              <span>Date: {new Date().toLocaleDateString(undefined, { dateStyle: "long" })}</span>
            </div>
            <p className="text-[10px] text-slate-400">Encounter ID: {visit.id.substring(0, 18)}…</p>
            {status === "approved" && (
              <p className="text-[10px] font-bold text-emerald-700">Official Clinical Approval Confirmed</p>
            )}
          </div>
        </div>

        {/* Patient Information Banner */}
        <div className="mt-6 rounded-2xl bg-slate-50 border border-slate-200 p-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Patient Name</span>
              <span className="text-sm font-bold text-slate-800">{patient.display_name || `Patient #${patient.id}`}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Age / Gender</span>
              <span className="font-semibold text-slate-800">{patient.age_years != null ? `${patient.age_years} Yrs` : "Not recorded"}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Clinical Diagnosis</span>
              <span className="font-bold text-purple-900">{activeDiagnosis}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Allergy Status</span>
              <span className="font-medium text-slate-700">
                {rx.activePatientContext?.allergy_status === "confirmed" && rx.activePatientContext.allergies.length > 0
                  ? `Known: ${rx.activePatientContext.allergies.join(", ")}`
                  : rx.activePatientContext?.allergy_status === "none"
                    ? "No known drug allergies (confirmed)"
                    : "Not established"}
              </span>
            </div>
          </div>
        </div>

        {/* Clinical Advisory / Red Flag Notice (Non-blocking warning) */}
        {redFlags.length > 0 && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50/80 p-4 text-xs text-amber-900 print:border-amber-400">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-bold text-amber-950">Clinical Advisory & Precautionary Notes (From Voice Analysis):</p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-900">
                {redFlags.map((flag, idx) => (
                  <li key={idx} className="font-medium">{flag}</li>
                ))}
              </ul>
              <p className="text-[10px] text-amber-800 italic">
                * Note: Doctor review applied. Prescription is authorized under direct clinical supervision.
              </p>
            </div>
          </div>
        )}

        {/* ── Rx Prescription Body ── */}
        <div className="mt-8 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <span className="text-3xl font-serif font-black text-purple-900 tracking-tight">℞</span>
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Prescribed Medications
            </span>
          </div>

          {/* Medicines List */}
          <div className="space-y-4">
            {medicines.map((med, index) => (
              <div 
                key={med.id} 
                className="group relative rounded-2xl border border-slate-200 bg-white p-4 transition-all hover:border-purple-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-purple-100 text-[10px] font-bold text-purple-800">
                      {index + 1}
                    </span>
                    {status === "approved" ? (
                      <span className="text-sm font-bold text-slate-900">{med.name}</span>
                    ) : (
                      <input
                        type="text"
                        value={med.name}
                        placeholder="Medicine name (e.g. Paracetamol)"
                        onChange={(e) => updateMedicine(med.id, "name", e.target.value)}
                        className="text-sm font-bold text-slate-900 placeholder-slate-400 border-b border-transparent focus:border-purple-500 focus:outline-none w-64 sm:w-80"
                      />
                    )}
                    {med.isAiSuggested && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-purple-50 px-1.5 py-0.5 text-[9px] font-semibold text-purple-700 border border-purple-100 print:hidden">
                        <Sparkles className="h-2.5 w-2.5" /> AI Suggested
                      </span>
                    )}
                  </div>

                  {status !== "approved" && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: `Remove ${med.name.trim() || "this medicine"}?`,
                          message: "It will be taken off this prescription.",
                          confirmLabel: "Remove",
                          kind: "delete",
                        });
                        if (ok) removeMedicine(med.id);
                      }}
                      title="Remove medicine"
                      className="text-slate-300 transition hover:text-rose-600 print:hidden"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Screening result carried from Step 4 (screen only, not printed). */}
                {med.override && (
                  <div className="mt-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] text-rose-900 print:hidden" data-testid={`override-${med.id}`}>
                    <p className="font-bold"><ShieldAlert className="mr-1 inline h-3.5 w-3.5" />Block overridden by the doctor ({new Date(med.override.at).toLocaleString()})</p>
                    <p className="mt-0.5"><strong>Reason:</strong> {med.override.reason}</p>
                    <ul className="mt-0.5 ml-4 list-disc">{med.override.blockedBy.map((b, i) => <li key={i}>{b}</li>)}</ul>
                  </div>
                )}
                {!med.override && med.safety && med.safety.notes.length > 0 && (
                  <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 print:hidden">
                    <p className="font-bold"><AlertTriangle className="mr-1 inline h-3.5 w-3.5" />Warnings noted when added</p>
                    <ul className="mt-0.5 ml-4 list-disc">{med.safety.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
                  </div>
                )}

                {/* Inline Allergy Conflict Warning if clinician adds or types a medication matching allergies */}
                {(() => {
                  const warn = getPrescriptionAllergyWarning(med.name, rx.activePatientContext?.allergies || []);
                  if (!warn) return null;
                  return (
                    <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-800 print:hidden animate-fadeIn">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0 text-rose-600" />
                      <span><strong>Safety Warning:</strong> {warn}. Please evaluate clinical tolerance or select an alternative.</span>
                    </div>
                  );
                })()}

                {/* Details Grid */}
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400">Dosage / Strength</label>
                    {status === "approved" ? (
                      <span className="font-medium text-slate-700">{med.dosage}</span>
                    ) : (
                      <input
                        type="text"
                        value={med.dosage}
                        placeholder="e.g. 500 mg Tablet"
                        onChange={(e) => updateMedicine(med.id, "dosage", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-slate-700 focus:border-purple-500 focus:outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400">Frequency / Regimen</label>
                    {status === "approved" ? (
                      <span className="font-medium text-slate-700">{med.frequency}</span>
                    ) : (
                      <input
                        type="text"
                        value={med.frequency}
                        placeholder="e.g. 1 Tablet TDS"
                        onChange={(e) => updateMedicine(med.id, "frequency", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-slate-700 focus:border-purple-500 focus:outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400">Duration</label>
                    {status === "approved" ? (
                      <span className="font-medium text-slate-700">{med.duration}</span>
                    ) : (
                      <input
                        type="text"
                        value={med.duration}
                        placeholder="e.g. 5 Days"
                        onChange={(e) => updateMedicine(med.id, "duration", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-slate-700 focus:border-purple-500 focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                {/* Instructions */}
                <div className="mt-2.5">
                  <label className="block text-[10px] font-semibold text-slate-400">Special Instructions / Directions</label>
                  {status === "approved" ? (
                    <p className="text-xs text-slate-600 italic">{med.instructions || "As directed."}</p>
                  ) : (
                    <input
                      type="text"
                      value={med.instructions}
                      placeholder="e.g. Take after food with plenty of water."
                      onChange={(e) => updateMedicine(med.id, "instructions", e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-slate-700 focus:border-purple-500 focus:outline-none"
                    />
                  )}
                </div>
              </div>
            ))}

            {medicines.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                No medicines yet. Add them from the ranking in the Medicines step, or click &quot;Add Medicine&quot; below to enter one manually.
              </div>
            )}
          </div>

          {/* Add Medicine Button */}
          {status !== "approved" && (
            <div className="print:hidden">
              <button
                type="button"
                onClick={addMedicine}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-dashed border-purple-300 bg-purple-50/50 px-4 py-2 text-xs font-bold text-purple-800 transition hover:bg-purple-100 hover:border-purple-400 active:scale-95"
              >
                <Plus className="h-4 w-4" /> Add Another Medication
              </button>
            </div>
          )}

          {/* Clinician Advice & Care Notes */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">General Patient Advice & Follow-up Instructions:</label>
            {status === "approved" ? (
              <p className="text-xs text-slate-800 leading-relaxed">{advice}</p>
            ) : (
              <textarea
                value={advice}
                rows={2}
                onChange={(e) => {
                  setAdvice(e.target.value);
                  persist(medicines, e.target.value, status);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-purple-500 focus:outline-none"
                placeholder="Enter patient lifestyle, hydration and follow-up advice..."
              />
            )}
          </div>
        </div>

        {/* ── Prescription Footer with Doctor Signature Stamp ── */}
        <div className="mt-12 flex flex-col sm:flex-row items-center justify-between border-t-2 border-slate-200 pt-6 gap-6">
          <div className="text-[10px] text-slate-400 space-y-0.5">
            <p>Generated via MediTrack Clinical Decision Support &amp; Voice Intelligence</p>
            <p>Authorized Doctor Prescription · Valid for outpatient dispensing</p>
            {approvedAt && <p className="font-semibold text-emerald-700">Digitally Verified: {new Date(approvedAt).toLocaleString()}</p>}
          </div>

          {/* Doctor Official Stamp / Signature Area */}
          <div className="text-center sm:text-right">
            <div className="inline-block rounded-xl border-2 border-purple-800/80 p-3 text-purple-900 bg-purple-50/30 -rotate-1 shadow-sm">
              <p className="text-[9px] font-black uppercase tracking-widest text-purple-800">Verified &amp; Prescribed</p>
              <p className="mt-1 font-serif text-sm font-bold">{doctorInfo.name}</p>
              <p className="text-[10px] font-medium text-slate-600">{doctorInfo.qualifications}</p>
              <p className="text-[9px] font-semibold text-purple-700">{doctorInfo.regNo}</p>
            </div>
            <p className="mt-1 text-[9px] text-slate-400">Doctor Signature &amp; Stamp</p>
          </div>
        </div>
      </div>

      {/* ── Print Specific Styles ── */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #doctor-prescription-sheet, #doctor-prescription-sheet * {
            visibility: visible !important;
          }
          #doctor-prescription-sheet {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 24px !important;
            border: none !important;
            box-shadow: none !important;
          }
          header, nav, aside, button, .print\\:hidden {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 15mm;
          }
        }
      `}</style>
    </div>
  );
}
