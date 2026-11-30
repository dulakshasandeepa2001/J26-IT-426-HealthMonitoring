"use client";

import {
  RefreshCw,
  Sparkles,
  Stethoscope,
  Check,
  AlertTriangle,
  HeartPulse,
} from "lucide-react";
import type { usePrescription } from "./usePrescription";
import {
  conditionLabel,
  readComponent1Payload,
  symptomDuration,
  type Member1Details
} from "./analysisData";
import { buttonStyle, Unavailable } from "./PageFrame";
import { Member1Report } from "./Member1Report";
import { analysisRecordLabel } from "@/lib/productLanguage";

export function AnalysisResult({ rx }: { rx: ReturnType<typeof usePrescription> }) {
  const analysis = rx.activeAnalysis;
  const parsed = analysis ? readComponent1Payload(analysis.payload) : null;
  const linked =
    parsed &&
    Number(parsed.patient_id) === Number(rx.activePatient?.id) &&
    String(parsed.consultation_id) === String(rx.activeConsultation?.id) &&
    (parsed.schema_version === "1.0" || Number(parsed.doctor_id) === Number(rx.activeConsultation?.doctor));

  // Also check if payload has member1 directly
  const rawMember1 = (analysis?.payload?.member1 as Member1Details | undefined) || parsed?.member1;

  // Top candidate for non-member1 payloads
  const topCandidate = parsed?.condition_candidates?.length
    ? parsed.condition_candidates.reduce((best, curr) => (curr.confidence > best.confidence ? curr : best))
    : null;

  const isApplied = topCandidate
    ? rx.diagnosisContext.trim().toLowerCase() === conditionLabel(topCandidate.code).trim().toLowerCase() ||
      rx.diagnosisContext.trim().toLowerCase() === topCandidate.code.trim().toLowerCase()
    : false;

  return (
    <div className="space-y-4">
      {/* ── Empty State ── */}
      {!analysis ? (
        <Unavailable title="Structured voice-analysis result unavailable">
          {rx.activeConsultation
            ? "Awaiting the consultation analysis. New results appear automatically while this visit is open."
            : "Select a consultation to load its analysis result."}
        </Unavailable>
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
                  {rx.diagnosisConfirmed ? "Confirmed by the doctor" : "Doctor confirmation required"}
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
                        Filled in the diagnosis box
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

          {/* Red flags (only when there are any) */}
          {parsed.severity.red_flags.length > 0 && (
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
          )}
        </div>
      ) : (
        /* ── An analysis in a format that cannot be shown ── */
        <Unavailable title="Voice analysis cannot be shown">
          Enter the diagnosis yourself after assessing the patient.
        </Unavailable>
      )}

      {rx.activeConsultation && !analysis && !rx.diagnosisConfirmed && (
        <button type="button" className={buttonStyle} onClick={rx.refreshAnalysis} disabled={rx.loading}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh analysis result
        </button>
      )}
    </div>
  );
}
