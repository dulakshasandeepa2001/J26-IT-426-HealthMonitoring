"use client";

import Link from "next/link";
<<<<<<< Updated upstream
import { useCallback, useRef, useState } from "react";
import { AlertTriangle, Check, ClipboardCheck, Loader2, Mic, RefreshCw, Stethoscope } from "lucide-react";
import { usePrescription } from "./usePrescription";
=======
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ClipboardCheck, FileText, FlaskConical, Loader2, Mic, RefreshCw, Stethoscope, Sparkles, ChevronDown, ChevronUp } from "lucide-react";
import { usePrescription, type SelectedDiagnosis } from "./usePrescription";
>>>>>>> Stashed changes
import { EncounterSelector } from "./EncounterSelector";
import { PatientContextForm, type PatientHistoryEditorHandle } from "./PatientContextForm";
import { AnalysisResult } from "./AnalysisResult";
import { SixConditionDraftFlow } from "./SixConditionDraftFlow";
<<<<<<< Updated upstream
import { controlStyle, PageFrame, Section, Unavailable } from "./PageFrame";
=======
import { DoctorPrescriptionPad, usePrescriptionPadState } from "./DoctorPrescriptionPad";
import { SmartMedicineRanker } from "./SmartMedicineRanker";
import { controlStyle, PageFrame, Section } from "./PageFrame";
import { LockedStep, WorkflowStepper, type WorkflowStep } from "./WorkflowStepper";
>>>>>>> Stashed changes

function Badge({ label, variant }: { label: string; variant: "green" | "amber" | "rose" | "slate" }) {
  const colours = {
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    rose: "bg-rose-50 text-rose-700 border-rose-200",
    slate: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${colours[variant]}`}>
      {label}
    </span>
  );
}

// Workspace progress that is not saved on the server is kept per visit for this browser tab,
// so a page refresh continues where the doctor was instead of starting over.
interface WorkspaceUi { rankingOpen: boolean; rankingRun: boolean; view: "pad" | "screening" }
const DEFAULT_UI: WorkspaceUi = { rankingOpen: false, rankingRun: false, view: "pad" };
const uiKey = (visitId: string) => `meditrack_workspace_ui_${visitId}`;
function readUi(visitId: string): WorkspaceUi {
  try {
    return { ...DEFAULT_UI, ...JSON.parse(sessionStorage.getItem(uiKey(visitId)) ?? "{}") };
  } catch {
    return DEFAULT_UI;
  }
}

// ─── Main component ───────────────────────────────────────────────────────────
<<<<<<< Updated upstream
export default function PrescriptionWorkspace({ requestedConsultation }: { requestedConsultation?: string }) {
  const rx = usePrescription(requestedConsultation);
=======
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
  const showAiRanker = ui.rankingOpen;
  const viewMode = ui.view;
  const setViewMode = (view: WorkspaceUi["view"]) => updateUi({ view });
>>>>>>> Stashed changes
  const historyEditor = useRef<PatientHistoryEditorHandle>(null);
  const [clinicalHost, setClinicalHost] = useState<HTMLDivElement | null>(null);
  const reviewHistory = useCallback(() => historyEditor.current?.open(), []);

  // Derived flags
  const hasConsultation = !!rx.activeConsultation;
  const diagnosis = rx.diagnoses.find((item) => item.consultation === rx.activeConsultation?.id);
  const screeningKey = JSON.stringify([rx.activeConsultation?.id, rx.activePatient?.id, rx.activePatient?.birthday, rx.activeAnalysis?.payload, diagnosis]);

  // ── Step gating: each step needs every previous step to be complete ──
  const step1Done = hasConsultation && !!rx.activePatient;
  const step2Done = step1Done && !rx.patientHistoryPending;
  const step3Done = step2Done && rx.diagnosisConfirmed;
  const rankingRun = !!rx.activeConsultation && ui.rankingRun;
  const step4Done = step3Done && (rankingRun || padState.medicines.length > 0);
  const step5Done = step4Done && padState.status === "approved";
  const canConfirm = step2Done && rx.diagnosisContext.trim().length > 0 && !rx.diagnosisConfirmed;

  // Ranking uses only the doctor-confirmed diagnosis; the server reads the reviewed Step 2 record itself.
  const confirmedDiagnosis = diagnosis?.condition_label ?? (rx.diagnosisConfirmed ? rx.diagnosisContext.trim() : "");

  const steps: WorkflowStep[] = [
    { id: "step-patient", label: "Patient details", hint: "Open a patient from the dashboard live queue", done: step1Done },
    { id: "patient-medicine-history", label: "Allergies & medicines", hint: "Review with the patient and save", done: step2Done },
    { id: "step-diagnosis", label: "Diagnosis", hint: "Check the voice analysis and confirm", done: step3Done },
    { id: "step-ranking", label: "Medicine ranking", hint: "Run the AI ranking and select medicines", done: step4Done },
    { id: "step-prescription", label: "Prescription", hint: "Review the pad and approve", done: step5Done },
  ];

  function toggleRanker() {
    if (!step3Done) return;
    updateUi({ rankingOpen: !ui.rankingOpen, rankingRun: true });
  }

  // After a refresh, scroll to the step the doctor was on (only once real progress exists).
  const resumeTarget = steps.find((step) => !step.done)?.id ?? "step-prescription";
  const latestTarget = useRef(resumeTarget);
  useEffect(() => { latestTarget.current = resumeTarget; }, [resumeTarget]);
  const resumedFor = useRef<string | null>(null);
  useEffect(() => {
    if (rx.loading || !visitId || resumedFor.current === visitId) return;
    resumedFor.current = visitId;
    // Wait for Step 2 to report its saved state before choosing the step.
    const timer = window.setTimeout(() => {
      const target = latestTarget.current;
      if (!["step-patient", "patient-medicine-history"].includes(target)) {
        document.getElementById(target)?.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [rx.loading, visitId]);

  return (
    <PageFrame
      title="Prescription Workspace"
      description="Follow the steps in order: patient details, allergies and current medicines, diagnosis confirmation, AI medicine ranking, then the prescription."
    >
      {rx.error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Backend error</p>
            <p className="mt-0.5">{rx.error}</p>
            {rx.accessDenied && <Link href="/login" className="mt-2 inline-block font-bold underline">Sign in as a doctor</Link>}
          </div>
          <button type="button" onClick={rx.loadAll} className="ml-auto inline-flex items-center gap-1 font-bold hover:underline">
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {/* ── Loading overlay ── */}
      {rx.loading && (
        <div className="flex items-center gap-2 text-xs text-purple-600">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading prescription data…
        </div>
      )}

      <WorkflowStepper steps={steps} />

      {/* ── Step 1 · Patient details (from the dashboard handoff) ── */}
      <Section id="step-patient" title="Step 1 · Patient details" icon={Stethoscope} className="scroll-mt-24">
        <EncounterSelector key={rx.activePatient?.id ?? "none"} rx={rx} handoffOnly />
      </Section>

      {/* ── Step 2 · Allergies and current medicines ── */}
      <Section id="patient-medicine-history" title="Step 2 · Patient information (allergies & current medicines)" icon={ClipboardCheck} className="scroll-mt-24">
        {step1Done ? (
          <PatientContextForm key={`${rx.activeConsultation!.id}:${rx.activePatientContext?.updated_at ?? "new"}`} rx={rx} editorRef={historyEditor} />
        ) : (
          <LockedStep title="Waiting for a patient from the live queue">
            Patient information opens automatically when you press &quot;Accept &amp; Proceed to Prescription Workspace&quot; on the Doctor Dashboard.
          </LockedStep>
        )}
<<<<<<< Updated upstream
        <div id="patient-clinical-inputs" ref={setClinicalHost} className="mt-5 scroll-mt-24" />
=======
        <div id="patient-clinical-inputs" ref={setClinicalHost} className={viewMode === "screening" && step4Done ? "mt-5 scroll-mt-24" : "hidden"} />
>>>>>>> Stashed changes
      </Section>

      {/* ── Step 3 · Voice analysis (left) and diagnosis confirmation (right) ── */}
      <div id="step-diagnosis" className="grid scroll-mt-24 grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Section title="Step 3 · Structured voice-analysis result" icon={Mic}>
          {step2Done ? (
            <AnalysisResult key={rx.activeConsultation?.id ?? "none"} rx={rx} />
          ) : (
            <LockedStep title="Complete Step 2 first">
              Save the patient&apos;s allergies and current medicines (or confirm &quot;None reported&quot;) to review the voice analysis.
            </LockedStep>
          )}
        </Section>

        <Section title="Step 3 · Clinician diagnosis confirmation" icon={Stethoscope}>
          {!step2Done && (
            <div className="mb-4">
              <LockedStep title="Complete Step 2 first">The diagnosis can be confirmed after patient information is saved for this visit.</LockedStep>
            </div>
          )}
          <fieldset aria-describedby="diagnosis-confirmation-help" className="space-y-4" disabled={!step2Done}>
            <div className="space-y-1.5">
              <label htmlFor="diagnosis-context" className="text-xs font-semibold text-slate-700">
                Diagnosis context
                {rx.diagnosisConfirmed && <Badge label="Confirmed" variant="green" />}
              </label>
              <input
                id="diagnosis-context"
                placeholder={hasConsultation ? "Enter or correct the proposed diagnosis" : "Awaiting a patient from the live queue"}
                className={controlStyle}
                disabled={!step2Done || rx.diagnosisConfirmed}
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
              I confirm the diagnosis context for this authorized patient encounter.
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
            Review and correct the proposed diagnosis, then confirm it. Medicine ranking (Step 4) uses only the confirmed diagnosis.
          </p>
        </Section>
      </div>

<<<<<<< Updated upstream
      <SixConditionDraftFlow key={screeningKey} rx={rx} onReviewHistory={reviewHistory} clinicalHost={clinicalHost} />
=======
      {/* ── Step 4 · AI Clinical Medicine Ranking ── */}
      <div id="step-ranking" className="scroll-mt-24 rounded-3xl border border-indigo-200/80 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-white p-4 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-700 to-indigo-600 text-white shadow-md">
              <Sparkles className="h-5 w-5 text-amber-300" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                  Step 4 · AI Clinical Medicine Ranking
                </h3>
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold text-purple-800">
                  Pilot
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {step3Done ? (
                  <>Ranks candidate medicines for the confirmed diagnosis: <span className="font-bold text-purple-900">{confirmedDiagnosis}</span></>
                ) : (
                  "Locked until the diagnosis is confirmed in Step 3."
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            id="ai-medicine-ranking-toggle-btn"
            onClick={toggleRanker}
            disabled={!step3Done}
            className={`inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-black transition-all shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
              showAiRanker && step3Done
                ? "bg-purple-900 text-white ring-2 ring-purple-400 shadow-purple-200"
                : "bg-gradient-to-r from-purple-700 via-indigo-600 to-purple-800 text-white hover:from-purple-800 hover:to-indigo-700 shadow-purple-200"
            }`}
          >
            <Sparkles className="h-4 w-4 text-amber-300" />
            <span>AI Clinical Medicine Ranking</span>
            {showAiRanker && step3Done ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Ranking runs only after the doctor clicks the button */}
        {showAiRanker && step3Done && (
          <div className="mt-4 pt-4 border-t border-indigo-100/80 animate-fadeIn">
            <SmartMedicineRanker
              consultationId={rx.activeConsultation!.id}
              padMedicineNames={padState.medicines.map((m) => m.name)}
              disabled={padState.status === "approved"}
              onAdd={padState.handleAddScreened}
            />
          </div>
        )}
      </div>

      {/* ── Step 5 · Prescription ── */}
      <div id="step-prescription" className="scroll-mt-24">
        {!step4Done ? (
          <Section title="Step 5 · Doctor's Prescription Pad" icon={FileText}>
            <LockedStep title="Complete Step 4 first">
              Run the AI medicine ranking for the confirmed diagnosis. The prescription pad then opens empty; add medicines from the ranking or manually.
            </LockedStep>
          </Section>
        ) : (
          <>
            {/* ── Prescription Experience Tabs ── */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 print:hidden">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode("pad")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition shadow-sm ${
                    viewMode === "pad"
                      ? "bg-purple-900 text-white ring-2 ring-purple-600/50"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <FileText className="h-4 w-4" /> Step 5 · Doctor&apos;s Prescription Pad
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("screening")}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition shadow-sm ${
                    viewMode === "screening"
                      ? "bg-purple-900 text-white ring-2 ring-purple-600/50"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <FlaskConical className="h-4 w-4" /> Algorithmic Screening Engine (Rule Inspector)
                </button>
              </div>

              <span className="text-[11px] font-medium text-slate-400">
                {viewMode === "pad"
                  ? "Full clinician control · Non-blocking editable prescription"
                  : "Automated knowledge-base checks"}
              </span>
            </div>

            {/* ── View 1: Doctor's Prescription Pad (Rx Slip) ── */}
            {viewMode === "pad" && (
              <DoctorPrescriptionPad rx={rx} padState={padState} />
            )}

            {/* ── View 2: Algorithmic Screening Engine (Rule Inspector) ── */}
            {viewMode === "screening" && (
              <SixConditionDraftFlow key={screeningKey} rx={rx} onReviewHistory={reviewHistory} clinicalHost={clinicalHost} />
            )}
          </>
        )}
      </div>
>>>>>>> Stashed changes

    </PageFrame>
  );
}
