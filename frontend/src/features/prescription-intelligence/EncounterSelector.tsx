"use client";
import { interfaceText } from "@/lib/productLanguage";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AlertTriangle, Cake, CalendarDays, Check, Clock, Loader2, MessageSquareQuote, Plus, Ticket } from "lucide-react";
import type { usePrescription } from "./usePrescription";
import { buttonStyle, controlStyle, Unavailable } from "./PageFrame";
import { visitDetails } from "./visitDetails";
import { consultationReference } from "./consultationReference";

type Prescription = ReturnType<typeof usePrescription>;
function ManualVisitForm({ rx, onStatus }: { rx: Prescription; onStatus: (message: string) => void }) {
  const [reason, setReason] = useState("");
  async function startVisit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onStatus("");
    if (await rx.startConsultation(reason)) {
      onStatus("New visit saved. The registered patient ID stays the same.");
    }
  }
  return (
    <details className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <summary className="cursor-pointer text-xs font-semibold text-slate-700">Start a visit manually</summary>
      <form onSubmit={startVisit} className="mt-3 space-y-3">
        <p className="text-xs font-bold text-slate-700">Start a new visit for this patient</p>
        <div className="space-y-1.5">
          <label htmlFor="visit-reason" className="text-xs font-semibold text-slate-700">Reason for visit</label>
          <input id="visit-reason" className={controlStyle} value={reason} maxLength={300} required disabled={rx.loading}
            placeholder="Enter the reason for this visit" onChange={(event) => setReason(event.target.value)} />
        </div>
        <button type="submit" className={buttonStyle} disabled={rx.loading || !reason.trim()}>
          {rx.loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          Start new consultation
        </button>
        <p className="text-xs text-slate-500">Use this when a visit has not already been created. A linked consultation opens automatically. Previous visit reasons and diagnoses are not copied.</p>
      </form>
    </details>
  );
}

function VisitSummary({ rx }: { rx: Prescription }) {
  if (!rx.activeConsultation) return null;
  const details = visitDetails(rx.activeConsultation, rx.activeAnalysis);
  return (
    <dl className="grid gap-2 rounded-2xl border border-slate-200 p-3 text-xs sm:grid-cols-2">
      <div><dt className="font-semibold text-slate-600">Consultation ID</dt><dd className="mt-1 break-all font-mono font-semibold tracking-wide text-purple-700" data-testid="consultation-reference">{consultationReference(rx.activeConsultation.id)}</dd>
        <details className="mt-2 text-slate-500"><summary className="cursor-pointer">Technical record ID</summary><p className="mt-1 break-all" data-testid="consultation-id">{rx.activeConsultation.id}</p></details>
      </div>
      <div><dt className="font-semibold text-slate-600">Visit status</dt><dd className="mt-1">{rx.activeConsultation.is_demo ? "Synthetic research consultation" : "Saved encounter"}</dd></div>
      <div className="sm:col-span-2"><dt className="font-semibold text-slate-600">Recorded visit reason</dt><dd className="mt-1" data-testid="current-visit-reason">{details?.reason ? interfaceText(details.reason) : "Not recorded"}</dd></div>
      {details?.complaint && <div className="sm:col-span-2"><dt className="font-semibold text-slate-600">Reported chief complaint — confirm for this visit</dt><dd className="mt-1" data-testid="current-visit-complaint">{details.complaint}</dd></div>}
    </dl>
  );
}

function PatientSummary({ rx }: { rx: Prescription }) {
  if (!rx.activePatient) return null;
  return (
    <div className="rounded-2xl border border-purple-100 bg-purple-50 p-3 text-xs text-purple-900">
      <p className="font-bold">{rx.activePatient.display_name} · Patient #{rx.activePatient.id}</p>
      <p className="mt-1">Registered username: {rx.activePatient.username}</p>
      <p className="mt-1">Registered DOB: {rx.activePatient.birthday ?? "Not recorded"}</p>
      <p className="mt-1">Age: {rx.activePatient.age_years != null ? `${rx.activePatient.age_years} years` : "Unavailable"}</p>
      {rx.activePatient.age_years == null && <p className="mt-1 text-amber-800">{rx.activePatient.dob_status === "future" ? "The registered DOB is in the future. Correct the registration record." : "A valid registered DOB is needed to calculate age."}</p>}
    </div>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "P") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** Patient card for a visit opened from the Consultation Room (Step 1). */
function HandoffPatientCard({ rx }: { rx: Prescription }) {
  const patient = rx.activePatient!;
  const visit = rx.activeConsultation!;
  const details = visitDetails(visit, rx.activeAnalysis);
  const token = /\((#[^)]+)\)/.exec(visit.reason)?.[1];
  const started = new Date(visit.started_at);
  const child = patient.age_years != null && patient.age_years < 18;
  const facts = [
    { icon: Cake, label: "Age", value: patient.age_years != null ? `${patient.age_years} years` : "Not recorded" },
    { icon: CalendarDays, label: "Date of birth", value: patient.birthday ? formatDate(patient.birthday) : "Not recorded" },
    ...(token ? [{ icon: Ticket, label: "Queue token", value: token }] : []),
    { icon: Clock, label: "Visit started", value: Number.isNaN(started.getTime()) ? "—" : started.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) },
  ];
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-4 bg-gradient-to-r from-purple-50 via-indigo-50/60 to-white px-5 py-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-lg font-black text-white shadow-md shadow-purple-600/20">
          {initials(patient.display_name || patient.username)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-black tracking-tight text-slate-900">{patient.display_name || patient.username}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-600 ring-1 ring-slate-200">Patient #{patient.id}</span>
            {patient.username !== patient.display_name && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-600 ring-1 ring-slate-200">@{patient.username}</span>
            )}
            {child && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">Child · weight needed below</span>}
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" /> In consultation
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
        {facts.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-2.5 bg-white px-4 py-3">
            <Icon className="h-4 w-4 shrink-0 text-purple-500" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
              <dd className="truncate text-sm font-bold text-slate-800">{value}</dd>
            </div>
          </div>
        ))}
      </dl>

      {patient.age_years == null && (
        <p className="flex items-start gap-2 border-t border-amber-100 bg-amber-50 px-5 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {patient.dob_status === "future"
            ? "The registered date of birth is in the future. Correct the registration record."
            : "No valid date of birth is registered, so age-based dose checks cannot run."}
        </p>
      )}

      {details.complaint && (
        <div className="border-t border-slate-100 px-5 py-4">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <MessageSquareQuote className="h-3.5 w-3.5" aria-hidden="true" /> Chief complaint (from the consultation)
          </p>
          <p className="mt-1.5 rounded-xl border-l-4 border-purple-400 bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700" data-testid="current-visit-complaint">
            {details.complaint}
          </p>
        </div>
      )}
    </div>
  );
}

export function EncounterSelector({ rx, allowManualVisit = true, handoffOnly = false }: { rx: Prescription; allowManualVisit?: boolean; handoffOnly?: boolean }) {
  const [savedMessage, setSavedMessage] = useState("");
  const visits = rx.consultations.filter((item) => item.patient === rx.activePatient?.id);

  if (handoffOnly) {
    // The patient arrives from the dashboard's live queue; the doctor does not pick one here.
    if (rx.loading && !rx.activePatient) return null;
    if (!rx.activePatient || !rx.activeConsultation) {
      return (
        <Unavailable title="No patient opened yet">
          Open the Consultation Room, call a patient from your live consultation queue, run the voice analysis and press
          {" "}&quot;Accept &amp; Proceed to Prescription Workspace&quot;. That patient&apos;s details are filled in here automatically.
          {" "}<Link href="/doctor/consultation-room" className="font-bold text-purple-700 underline">Go to the Consultation Room</Link>
        </Unavailable>
      );
    }
    return <HandoffPatientCard rx={rx} />;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="patient-select" className="text-xs font-semibold text-slate-700">Assigned registered patient</label>
        <select id="patient-select" className={controlStyle} value={rx.activePatient?.id ?? ""}
          disabled={rx.loading || rx.accessDenied || rx.patients.length === 0}
          onChange={(event) => rx.selectPatient(Number(event.target.value))}>
          <option value="">Select a patient</option>
          {rx.patients.map((patient) => (
            <option key={patient.id} value={patient.id}>#{patient.id} · {patient.display_name}</option>
          ))}
        </select>
        <p className="text-xs text-slate-500">Patients assigned to your doctor account appear here.</p>
      </div>

      {!rx.loading && !rx.error && rx.patients.length === 0 && (
        <Unavailable title="No patients assigned yet">
          Ask an administrator to assign a registered patient and create a consultation.
        </Unavailable>
      )}

      {rx.activePatient && (
        <>
          <PatientSummary rx={rx} />

          <div className="space-y-1.5">
            <label htmlFor="consultation-select" className="text-xs font-semibold text-slate-700">Active encounter / consultation</label>
            <select id="consultation-select" className={controlStyle} value={rx.activeConsultation?.id ?? ""}
              onChange={(event) => rx.selectConsultation(event.target.value)} disabled={rx.loading}>
              <option value="">Select a saved visit</option>
              {visits.map((visit) => (
                <option key={visit.id} value={visit.id}>
                  {new Date(visit.started_at).toLocaleString()} · {interfaceText(visit.reason)}{visit.is_demo ? " · Synthetic research" : ""}
                </option>
              ))}
            </select>
          </div>

          <VisitSummary rx={rx} />

          {allowManualVisit && <ManualVisitForm key={rx.activeConsultation?.id ?? "no-visit"} rx={rx} onStatus={setSavedMessage} />}
          {savedMessage && <p role="status" className="flex gap-2 text-xs text-emerald-700"><Check className="h-4 w-4" aria-hidden="true" />{savedMessage}</p>}

        </>
      )}
    </div>
  );
}
