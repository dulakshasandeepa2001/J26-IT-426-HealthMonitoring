"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, FileText, FlaskConical, Loader2,
  Mic, Pill, RefreshCw, Stethoscope, Sparkles,
} from "lucide-react";
import { usePrescription, type SelectedDiagnosis } from "./usePrescription";
import { EncounterSelector } from "./EncounterSelector";
import { PatientContextForm, type PatientHistoryEditorHandle } from "./PatientContextForm";
import { AnalysisResult } from "./AnalysisResult";
import { ClinicalScreeningFlow } from "./ClinicalScreeningFlow";
import { DoctorPrescriptionPad, usePrescriptionPadState } from "./DoctorPrescriptionPad";
import { SmartMedicineRanker } from "./SmartMedicineRanker";
import { controlStyle, PageFrame, Section } from "./PageFrame";
import { completedCount, LockedStep, WorkflowStepper, type WorkflowStep } from "./WorkflowStepper";

function Badge({ label, variant }: { label: string; variant: "green" | "amber" | "rose" | "slate" }) {
  const colours = {
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    rose: "bg-rose-50 text-rose-700 border-rose-200",
    slate: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span className={`ml-2 inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${colours[variant]}`}>
      {label}
    </span>
  );
}

// Wizard progress that is not saved on the server is kept per visit for this browser tab,
// so a page refresh continues on the same step instead of starting over. A new visit
// (a new "Accept & Proceed" from the Consultation Room) has its own key and starts at Step 1.
interface WorkspaceUi { step: number; manualMedicines: boolean; view: "pad" | "screening" }
const DEFAULT_UI: WorkspaceUi = { step: 0, manualMedicines: false, view: "pad" };
const uiKey = (visitId: string) => `meditrack_workspace_wizard_${visitId}`;
function readUi(visitId: string): WorkspaceUi {
  try {
    return { ...DEFAULT_UI, ...JSON.parse(sessionStorage.getItem(uiKey(visitId)) ?? "{}") };
  } catch {
    return DEFAULT_UI;
  }
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function PrescriptionWorkspace({ requestedConsultation, selectedDiagnosis }: {
  requestedConsultation?: string; selectedDiagnosis?: SelectedDiagnosis;
}) {
  const rx = usePrescription(requestedConsultation, selectedDiagnosis);
  const padState = usePrescriptionPadState(rx);
  const visitId = rx.activeConsultation?.id ?? null;
  const [uiState, setUiState] = useState<{ visit: string; ui: WorkspaceUi } | null>(null);
  // Read during render only once a visit is loaded (client side), never on the server.
  const ui = visitId ? (uiState?.visit === visitId ? uiState.ui : readUi(visitId)) : DEFAULT_UI;
  const updateUi = (patch: Partial<WorkspaceUi>) => {
    if (!visitId) return;
    const next = { ...ui, ...patch };
    setUiState({ visit: visitId, ui: next });
    sessionStorage.setItem(uiKey(visitId), JSON.stringify(next));
  };
  const viewMode = ui.view;
  const historyEditor = useRef<PatientHistoryEditorHandle>(null);
  const wizardTop = useRef<HTMLDivElement>(null);
  const [clinicalHost, setClinicalHost] = useState<HTMLDivElement | null>(null);

  // Derived flags
  const hasConsultation = !!rx.activeConsultation;
  const diagnosis = rx.diagnoses.find((item) => item.consultation === rx.activeConsultation?.id);
  const screeningKey = JSON.stringify([rx.activeConsultation?.id, rx.activePatient?.id, rx.activePatient?.birthday, rx.activeAnalysis?.payload, diagnosis]);

  // ── Step completion: each step needs every previous step to be complete ──
  const patientReady = hasConsultation && !!rx.activePatient;
  const patientDone = patientReady && !rx.patientHistoryPending;
  const diagnosisDone = patientDone && rx.diagnosisConfirmed;
  const medicinesDone = diagnosisDone && (padState.medicines.length > 0 || ui.manualMedicines);
  const prescriptionDone = medicinesDone && padState.status === "approved";
  const canConfirm = patientDone && rx.diagnosisContext.trim().length > 0 && !rx.diagnosisConfirmed;

  // Ranking uses only the doctor-confirmed diagnosis; the server reads the reviewed patient record itself.
  const confirmedDiagnosis = diagnosis?.condition_label ?? (rx.diagnosisConfirmed ? rx.diagnosisContext.trim() : "");

  const steps: WorkflowStep[] = [
    { id: "step-patient", label: "Patient & allergies", hint: "Check the patient, then review and save allergies and current medicines.", done: patientDone },
    { id: "step-diagnosis", label: "Diagnosis", hint: "Check the voice analysis and confirm the diagnosis.", done: diagnosisDone },
    { id: "step-medicines", label: "Medicines", hint: "Review the ranked medicines and add them to the prescription.", done: medicinesDone },
    { id: "step-prescription", label: "Prescription", hint: "Review the prescription pad and approve it.", done: prescriptionDone },
  ];
  const lastStep = steps.length - 1;
  // The saved step is shown unless an earlier step is no longer complete (for example the
  // allergies were edited again); then the first incomplete step is shown.
  const reachable = Math.min(completedCount(steps), lastStep);
  const current = Math.min(ui.step, reachable);
  const currentDone = steps[current].done;

  function goTo(index: number) {
    if (index < 0 || index > reachable) return;
    updateUi({ step: index });
    wizardTop.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  // From the screening view: go back to Step 1 and open the allergy / medicine editor.
  const reviewHistory = useCallback(() => {
    if (visitId) {
      const next = { ...readUi(visitId), step: 0 };
      setUiState({ visit: visitId, ui: next });
      sessionStorage.setItem(uiKey(visitId), JSON.stringify(next));
    }
    window.setTimeout(() => historyEditor.current?.open(), 50);
  }, [visitId]);

  const panel = (index: number) => (current === index ? "space-y-6" : "hidden");

  return (
    <PageFrame
      title="Prescription Workspace"
      description="Complete one step at a time. Confirm each step, then press Next."
    >
      {rx.error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Something went wrong</p>
            <p className="mt-0.5">{rx.error}</p>
            {rx.accessDenied && <Link href="/login" className="mt-2 inline-block font-bold underline">Sign in as a doctor</Link>}
          </div>
          <button type="button" onClick={rx.loadAll} className="ml-auto inline-flex items-center gap-1 font-bold hover:underline">
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {rx.loading && (
        <div className="flex items-center gap-2 text-xs text-purple-600">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading…
        </div>
      )}

      <div ref={wizardTop} className="scroll-mt-24">
        <WorkflowStepper steps={steps} current={current} onSelect={goTo} />
      </div>

      {/* Every step stays mounted (hidden when not current) so its state and saved checks remain available. */}

      {/* ── Step 1 · Patient, allergies and current medicines ── */}
      <div id="step-patient" className={panel(0)}>
        <Section title="Patient details" icon={Stethoscope}>
          <EncounterSelector key={rx.activePatient?.id ?? "none"} rx={rx} handoffOnly />
        </Section>
        <Section id="patient-medicine-history" title="Allergies & current medicines" icon={ClipboardCheck}>
          {patientReady ? (
            <PatientContextForm key={`${rx.activeConsultation!.id}:${rx.activePatientContext?.updated_at ?? "new"}`} rx={rx} editorRef={historyEditor} />
          ) : (
            <LockedStep title="Waiting for a patient from the live queue">
              Patient information opens automatically when you press &quot;Accept &amp; Proceed to Prescription Workspace&quot; in the Consultation Room.
            </LockedStep>
          )}
        </Section>
      </div>

      {/* ── Step 2 · Voice analysis (left) and diagnosis confirmation (right) ── */}
      <div id="step-diagnosis" className={current === 1 ? "grid grid-cols-1 items-start gap-6 xl:grid-cols-2" : "hidden"}>
        <Section title="Voice analysis result" icon={Mic}>
          {patientDone && <AnalysisResult key={rx.activeConsultation?.id ?? "none"} rx={rx} />}
        </Section>

        <Section title="Confirm the diagnosis" icon={Stethoscope}>
          <fieldset aria-describedby="diagnosis-confirmation-help" className="space-y-4" disabled={!patientDone}>
            <div className="space-y-1.5">
              <label htmlFor="diagnosis-context" className="text-xs font-semibold text-slate-700">
                Diagnosis
                {rx.diagnosisConfirmed && <Badge label="Confirmed" variant="green" />}
              </label>
              <input
                id="diagnosis-context"
                placeholder="Enter or correct the proposed diagnosis"
                className={controlStyle}
                disabled={!patientDone || rx.diagnosisConfirmed}
                value={rx.diagnosisContext}
                onChange={(e) => rx.setDiagnosisContext(e.target.value)}
              />
            </div>
            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-purple-600"
                checked={rx.diagnosisConfirmed}
                disabled={!canConfirm}
                onChange={() => {
                  if (canConfirm) rx.confirmDiagnosis();
                }}
              />
              I confirm this diagnosis for this patient.
            </label>
            {canConfirm && (
              <button
                type="button"
                onClick={rx.confirmDiagnosis}
                className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-purple-700 disabled:opacity-50"
                disabled={rx.loading}
              >
                {rx.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Confirm Diagnosis
              </button>
            )}
          </fieldset>
          <p id="diagnosis-confirmation-help" className="mt-4 text-xs leading-relaxed text-slate-500">
            Medicine ranking in the next step uses only the confirmed diagnosis.
          </p>
        </Section>
      </div>

      {/* ── Step 3 · Medicine ranking ── */}
      <div id="step-medicines" className={panel(2)}>
        <div className="rounded-3xl border border-indigo-200/80 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-700 to-indigo-600 text-white shadow-md">
                <Sparkles className="h-5 w-5 text-amber-300" />
              </span>
              <div>
                <h3 className="text-sm font-black tracking-tight text-slate-900">Ranked medicines</h3>
                <p className="text-[11px] text-slate-500">
                  For the confirmed diagnosis: <span className="font-bold text-purple-900">{confirmedDiagnosis || "—"}</span>
                </p>
              </div>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
              padState.medicines.length ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
            }`}>
              <Pill className="h-3.5 w-3.5" aria-hidden="true" />
              {padState.medicines.length} added to the prescription
            </span>
          </div>

          {/* The ranking runs only once the doctor reaches this step. */}
          {diagnosisDone && (current === 2 || current === 3 || padState.medicines.length > 0) && (
            <div className="mt-4 border-t border-indigo-100/80 pt-4">
              <SmartMedicineRanker
                consultationId={rx.activeConsultation!.id}
                padMedicineNames={padState.medicines.map((m) => m.name)}
                disabled={padState.status === "approved"}
                onAdd={padState.handleAddScreened}
              />
            </div>
          )}

          {!padState.medicines.length && !ui.manualMedicines && (
            <button
              type="button"
              onClick={() => updateUi({ manualMedicines: true })}
              className="mt-4 text-xs font-bold text-purple-700 hover:underline"
            >
              Skip and add medicines manually on the prescription pad
            </button>
          )}
        </div>
      </div>

      {/* ── Step 4 · Prescription ── */}
      <div id="step-prescription" className={panel(3)}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 print:hidden">
          {([
            { view: "pad", label: "Prescription pad", icon: FileText },
            { view: "screening", label: "Safety checks", icon: FlaskConical },
          ] as const).map(({ view, label, icon: Icon }) => (
            <button
              key={view}
              type="button"
              onClick={() => updateUi({ view })}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition ${
                viewMode === view
                  ? "bg-purple-900 text-white ring-2 ring-purple-600/50"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        {medicinesDone && viewMode === "pad" && <DoctorPrescriptionPad rx={rx} padState={padState} />}
        <div id="patient-clinical-inputs" ref={setClinicalHost} className={viewMode === "screening" && medicinesDone ? "scroll-mt-24" : "hidden"} />
        {medicinesDone && viewMode === "screening" && (
          <ClinicalScreeningFlow key={screeningKey} rx={rx} onReviewHistory={reviewHistory} clinicalHost={clinicalHost} />
        )}

        {prescriptionDone && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 print:hidden">
            <p className="flex items-center gap-2 text-sm font-bold text-emerald-900">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Prescription approved. All steps are complete.
            </p>
            <Link href="/doctor/consultation-room" className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">
              Back to Consultation Room
            </Link>
          </div>
        )}
      </div>

      {/* ── Step navigation ── */}
      <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur print:hidden">
        <button
          type="button"
          onClick={() => goTo(current - 1)}
          disabled={current === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <p className="hidden text-center text-[11px] font-medium text-slate-500 sm:block">
          {currentDone ? "This step is complete." : steps[current].hint}
        </p>
        {current < lastStep ? (
          <button
            type="button"
            onClick={() => goTo(current + 1)}
            disabled={!currentDone}
            className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs font-black text-white shadow-md shadow-purple-600/20 hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next: {steps[current + 1].label} <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <span className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black ${
            prescriptionDone ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500"
          }`}>
            {prescriptionDone ? <><CheckCircle2 className="h-4 w-4" /> Completed</> : "Approve the prescription to finish"}
          </span>
        )}
      </div>
    </PageFrame>
  );
}
