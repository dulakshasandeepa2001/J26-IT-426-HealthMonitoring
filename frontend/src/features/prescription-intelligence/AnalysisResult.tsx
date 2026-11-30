"use client";

import { useState, type FormEvent } from "react";
import { FlaskConical, RefreshCw } from "lucide-react";
import type { usePrescription } from "./usePrescription";
import { conditionLabel, HANDOFF_CONDITIONS, readComponent1Payload, symptomDuration, type DemoScenario } from "./analysisData";
import { buttonStyle, controlStyle, Unavailable } from "./PageFrame";
import { Member1Report } from "./Member1Report";
import { clinicalAnalysisDetails, analysisRecordLabel } from "@/lib/productLanguage";

export function AnalysisResult({ rx }: { rx: ReturnType<typeof usePrescription> }) {
  const [scenario, setScenario] = useState<DemoScenario | "">("");
  const analysis = rx.activeAnalysis;
  const parsed = analysis ? readComponent1Payload(analysis.payload) : null;
  const linked = parsed && parsed.patient_id === rx.activePatient?.id && parsed.consultation_id === rx.activeConsultation?.id
    && (parsed.schema_version === "1.0" || parsed.doctor_id === rx.activeConsultation?.doctor);

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (scenario) await rx.loadDemo(scenario);
  }

  return (
    <div className="space-y-4">
      {rx.activeConsultation?.is_demo && !analysis && (
        <form onSubmit={load} className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="flex items-center gap-2 text-xs font-bold text-amber-900"><FlaskConical className="h-4 w-4" aria-hidden="true" />Load consultation analysis</p>
          <p className="text-xs leading-relaxed text-amber-900">Choose a clinical scenario to load synthetic consultation data.</p>
          <label htmlFor="demo-scenario" className="block text-xs font-semibold text-slate-700">Analysis scenario</label>
          <select id="demo-scenario" className={controlStyle} value={scenario} disabled={rx.loading || rx.diagnosisConfirmed}
            onChange={(event) => setScenario(event.target.value as DemoScenario | "")}>
            <option value="">Select an analysis scenario</option>
            <option value="influenza">Influenza</option>
            <option value="chickenpox">Chickenpox</option>
            <option value="member1_influenza">Influenza — voice analysis</option>
            {HANDOFF_CONDITIONS.map((code) => <option key={code} value={`member1_v21_${code}`}>Clinical analysis — {conditionLabel(code)}</option>)}
          </select>
          <button type="submit" className={buttonStyle} disabled={rx.loading || rx.diagnosisConfirmed || !scenario}>Load analysis</button>
          {rx.diagnosisConfirmed && <p className="text-xs text-amber-900">Diagnosis is already confirmed. Start a new research visit to load another analysis.</p>}
        </form>
      )}

      {!analysis ? (
        <Unavailable title="Structured voice-analysis result unavailable">
          {rx.activeConsultation ? "Awaiting the consultation analysis. New results appear automatically while this visit is open." : "Select a consultation to load its analysis result."}
        </Unavailable>
<<<<<<< Updated upstream
=======
      ) : rawMember1 ? (
        /* ── Rich Voice Analysis UI (Member 1 format) ── */
        <Member1Report
          details={rawMember1}
          onUseDiagnosis={(diag) => rx.setDiagnosisContext(diag)}
          diagnosisConfirmed={rx.diagnosisConfirmed}
          currentDiagnosis={rx.diagnosisContext}
          referenceLabel={analysisRecordLabel(analysis.analysis_reference, analysis.id)}
          importedAt={analysis.imported_at}
        />
      ) : parsed && linked ? (
        /* ── Legacy / Standard Schema 1.0 UI ── */
        <div className="space-y-4 text-xs leading-relaxed">
          {/* Header Bar */}
          <div className="overflow-hidden rounded-2xl border border-indigo-800/40 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 text-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-7 items-end gap-1 rounded-lg bg-white/10 px-2 py-1">
                  <span className="h-3 w-1 animate-pulse rounded-full bg-teal-400" />
                  <span className="h-5 w-1 animate-pulse rounded-full bg-teal-300" />
                  <span className="h-2 w-1 animate-pulse rounded-full bg-cyan-400" />
                  <span className="h-6 w-1 animate-pulse rounded-full bg-teal-200" />
                </div>
                <div>
                  <h3 className="font-bold text-white">Consultation Analysis Payload</h3>
                  <p className="text-[11px] text-slate-300">Format Schema {parsed.schema_version} · ML Handoff</p>
                </div>
              </div>
              <span className="rounded-full border border-teal-400/30 bg-teal-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-teal-300">
                Processed · Clinician Review Required
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-slate-400">
              <span>
                Ref:{" "}
                <strong className="font-mono text-slate-200">
                  {analysisRecordLabel(analysis.analysis_reference, analysis.id)}
                </strong>
              </span>
              <span>
                Received: <strong className="text-slate-200">{new Date(analysis.imported_at).toLocaleString()}</strong>
              </span>
            </div>
          </div>

          {/* Primary Condition Candidate */}
          {topCandidate && (
            <div className="relative overflow-hidden rounded-2xl border-2 border-indigo-200 bg-white p-4 shadow-xs">
              <div className="absolute top-0 right-0 left-0 h-1 bg-gradient-to-r from-purple-600 to-teal-400" />
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-purple-800">
                  <Sparkles className="h-4 w-4 text-purple-600" />
                  Primary Candidate Condition
                </span>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold capitalize">
                  {parsed.severity.level} Severity
                </span>
              </div>
              <h3 className="mt-2 text-base font-extrabold text-slate-900">{conditionLabel(topCandidate.code)}</h3>

              <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-600">Model Confidence</span>
                  <span className="font-extrabold text-emerald-600">
                    {new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 }).format(
                      topCandidate.confidence
                    )}
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                    style={{ width: `${Math.round(topCandidate.confidence * 100)}%` }}
                  />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                <span className="text-[11px] text-slate-500">
                  {rx.diagnosisConfirmed ? "Confirmed by Doctor in Step 2" : "Doctor confirmation required"}
                </span>
                {!rx.diagnosisConfirmed && (
                  <button
                    type="button"
                    onClick={() => rx.setDiagnosisContext(conditionLabel(topCandidate.code))}
                    className="inline-flex items-center gap-1 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-purple-700"
                  >
                    {isApplied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Pre-filled in Step 2
                      </>
                    ) : (
                      <>
                        <Stethoscope className="h-3.5 w-3.5" />
                        Use as Diagnosis
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Reported Symptoms */}
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 font-bold text-slate-800">
              <HeartPulse className="h-3.5 w-3.5 text-purple-600" />
              Reported Symptoms ({parsed.symptoms.length})
            </h4>
            <div className="grid gap-2 sm:grid-cols-2">
              {parsed.symptoms.map((symptom) => (
                <div key={symptom.code} className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 capitalize">{symptom.code.replaceAll("_", " ")}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        symptom.present
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {symptom.present === null ? "Unknown" : symptom.present ? "Present" : "Absent"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{symptomDuration(symptom)}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Red flags */}
          {parsed.severity.red_flags.length > 0 ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4" />
                Reported Red Flags
              </p>
              <ul className="mt-1.5 list-inside list-disc">
                {parsed.severity.red_flags.map((flag) => (
                  <li key={flag}>{flag}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 text-emerald-900">
              <p className="font-semibold">🛡️ No red flags flagged in payload.</p>
            </div>
          )}

          {/* Technical JSON details */}
          <details className="group rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <summary className="flex cursor-pointer items-center justify-between font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" />
                View Clinical Analysis Details
              </span>
              <span className="text-[11px] text-purple-600 group-open:hidden">View JSON</span>
            </summary>
            <div className="mt-2 space-y-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                >
                  {copied ? "Copied!" : "Copy JSON"}
                </button>
              </div>
              <pre className="max-h-60 overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
                {JSON.stringify(clinicalAnalysisDetails(analysis.payload), null, 2)}
              </pre>
            </div>
          </details>
        </div>
>>>>>>> Stashed changes
      ) : (
        <>
          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div><dt className="font-semibold text-slate-600">Analysis reference</dt><dd className="mt-1 break-all">{analysisRecordLabel(analysis.analysis_reference, analysis.id)}</dd></div>
            <div><dt className="font-semibold text-slate-600">Received at</dt><dd className="mt-1">{new Date(analysis.imported_at).toLocaleString()}</dd></div>
          </dl>
          {parsed && linked ? (
            <>
              <div className={`rounded-2xl border p-3 text-xs ${parsed.is_demo ? "border-amber-200 bg-amber-50 text-amber-900" : "border-purple-200 bg-purple-50 text-purple-900"}`}>
                <p className="font-bold">{parsed.is_demo ? "Synthetic consultation data — clinician review required" : "Consultation analysis — clinician review required"}</p>
                <p className="mt-1">Analysis format version: {parsed.schema_version}</p>
                <p className="mt-1">{parsed.is_demo ? "The scores are fixed sample values, not measured model performance." : "Reported model scores require clinician interpretation."}</p>
                <p className="mt-1">{rx.diagnosisConfirmed ? "Doctor diagnosis confirmation is saved separately." : "Diagnosis has not been confirmed by the doctor."}</p>
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-700">Reported symptoms</h3>
                <ul className="mt-2 space-y-2 text-xs text-slate-600">
                  {parsed.symptoms.map((symptom) => <li key={symptom.code} className="flex flex-wrap justify-between gap-2 rounded-xl bg-slate-50 p-2.5">
                    <span className="capitalize">{symptom.code.replaceAll("_", " ")} · {symptom.present === null ? "Unknown" : symptom.present ? "Present" : "Not present"}</span>
                    <span>{symptomDuration(symptom)}</span>
                  </li>)}
                </ul>
                {!parsed.symptoms.length && <p className="mt-2 text-xs text-amber-800">No symptoms could be mapped to the pilot codes. Review the producer details and clarification messages.</p>}
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-700">Condition candidates — unconfirmed</h3>
                <ul className="mt-2 space-y-2 text-xs text-slate-600">
                  {parsed.condition_candidates.map((candidate) => <li key={candidate.code} className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-200 p-2.5">
                    <span className="font-semibold">{conditionLabel(candidate.code)}</span>
                    <span>{parsed.is_demo ? "Sample confidence" : "Reported model score"}: {new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 }).format(candidate.confidence)}</span>
                  </li>)}
                </ul>
                {!parsed.condition_candidates.length && <p className="mt-2 text-xs text-amber-800">No supported primary condition candidate. Review the reported diagnosis manually.</p>}
              </div>
              <p className="text-xs text-slate-600">Reported severity: <span className="font-semibold capitalize">{parsed.severity.level}</span></p>
              {parsed.severity.red_flags.length > 0 ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <p className="font-bold">Reported red flags</p>
                  <ul className="mt-1 list-inside list-disc">{parsed.severity.red_flags.map((flag) => <li key={flag}>{flag}</li>)}</ul>
                </div>
              ) : <p className="text-xs text-slate-500">{parsed.member1?.red_flag_assessment === "not_assessed" ? "Red flags were not assessed in this output. Clinician assessment is required." : parsed.member1 ? "The analysis includes an assessed red-flag list with no items. Clinician review is still required." : "No red flags were included in this payload."}</p>}
              {parsed.member1 && <Member1Report details={parsed.member1} />}
            </>
          ) : <p className="text-xs text-amber-800">{parsed ? "The payload IDs do not match this patient and visit." : "Saved analysis uses a legacy format. Its original payload is available below."}</p>}
          <details className="rounded-xl border border-slate-200 p-3">
            <summary className="cursor-pointer text-xs font-semibold text-slate-600">View clinical analysis details</summary>
            <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap break-words text-[11px] text-slate-600">{JSON.stringify(clinicalAnalysisDetails(analysis.payload), null, 2)}</pre>
          </details>
        </>
      )}
      {rx.activeConsultation && !analysis && !rx.diagnosisConfirmed && <button type="button" className={buttonStyle} onClick={rx.refreshAnalysis} disabled={rx.loading}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Refresh analysis result</button>}
    </div>
  );
}
