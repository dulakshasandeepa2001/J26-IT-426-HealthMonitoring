"use client";

import { Check, Clock, HeartPulse, Mic, Sparkles, Stethoscope, Thermometer } from "lucide-react";
import { HANDOFF_CONDITIONS, type HandoffCondition, type Member1Details } from "./analysisData";

const pilotCodes = ["influenza", "chickenpox"];

function percentage(value: number): string {
  return new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 0 }).format(value);
}

export interface Member1ReportProps {
  details: Member1Details;
  onUseDiagnosis?: (diagnosis: string) => void;
  diagnosisConfirmed?: boolean;
  currentDiagnosis?: string;
  referenceLabel?: string;
  importedAt?: string;
}

/** What the doctor needs from the voice consultation to confirm a diagnosis. */
export function Member1Report({
  details,
  onUseDiagnosis,
  diagnosisConfirmed = false,
  currentDiagnosis = "",
}: Member1ReportProps) {
  const body = details.raw_output.payload;
  const primary = body.primary_diagnosis;
  const notes = body.extracted_clinical_notes;
  const v21 = details.adapter_version === "member1-v2.1.0";
  const supported = v21
    ? HANDOFF_CONDITIONS.includes(primary.condition_code.toLowerCase() as HandoffCondition)
    : pilotCodes.includes(primary.condition_code.toLowerCase());
  const isApplied = [primary.condition_label, primary.condition_code]
    .some((value) => currentDiagnosis.trim().toLowerCase() === value.trim().toLowerCase());
  const confidencePct = Math.min(100, Math.max(4, Math.round((primary.confidence || 0) * 100)));
  const heard = body.transcript_summary?.trim() || notes?.chief_complaint?.trim() || "";
  const symptoms = (body.extracted_symptoms ?? []).filter((item) => item.present ?? true);
  const vitals = Object.entries(notes?.vital_signs_mentioned ?? {}).filter(([, value]) => String(value ?? "").trim());
  const others = body.differential_diagnoses ?? [];
  const severity = primary.severity_level?.toLowerCase();

  return (
    <div className="space-y-4 text-xs leading-relaxed">
      {/* What the patient said */}
      {heard && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <Mic className="h-3.5 w-3.5 text-purple-500" aria-hidden="true" /> What the patient said
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">&ldquo;{heard}&rdquo;</p>
        </div>
      )}

      {/* Suggested diagnosis */}
      <div className="relative overflow-hidden rounded-2xl border border-purple-200 bg-white p-4 shadow-xs">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-purple-600 via-indigo-500 to-teal-400" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-bold text-purple-800">
            <Sparkles className="h-4 w-4 text-purple-600" aria-hidden="true" /> Suggested diagnosis
          </p>
          {severity && (
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
              severity === "severe" ? "bg-rose-100 text-rose-700"
                : severity === "moderate" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
            }`}>
              {severity}
            </span>
          )}
        </div>

        <div className="mt-2 flex items-end justify-between gap-3">
          <h3 className="text-lg font-black tracking-tight text-slate-900">{primary.condition_label}</h3>
          <span className="text-lg font-black text-emerald-600">{percentage(primary.confidence || 0)}</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" style={{ width: `${confidencePct}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-slate-400">Match with the symptoms heard</p>

        {!supported && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
            Not one of the supported conditions. Enter the diagnosis yourself after assessment.
          </p>
        )}

        {onUseDiagnosis && !diagnosisConfirmed && supported && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            {isApplied ? (
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-purple-700">
                <Check className="h-3.5 w-3.5" aria-hidden="true" /> Filled in the diagnosis box
              </p>
            ) : (
              <button
                type="button"
                onClick={() => onUseDiagnosis(primary.condition_label)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-purple-700"
              >
                <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" /> Use this diagnosis
              </button>
            )}
          </div>
        )}
      </div>

      {/* Symptoms and vitals heard */}
      {(symptoms.length > 0 || vitals.length > 0) && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 font-bold text-slate-800">
            <HeartPulse className="h-3.5 w-3.5 text-purple-600" aria-hidden="true" /> Symptoms heard
          </p>
          <div className="flex flex-wrap gap-1.5">
            {symptoms.map((item, index) => (
              <span key={`${item.symptom}-${index}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-800">
                {item.symptom}
                {item.duration && !/^(unspecified|unknown|not stated|n\/a)$/i.test(item.duration.trim()) && (
                  <span className="inline-flex items-center gap-0.5 font-medium text-slate-400">
                    <Clock className="h-3 w-3" aria-hidden="true" />{item.duration}
                  </span>
                )}
              </span>
            ))}
            {vitals.map(([key, value]) => (
              <span key={key} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
                <Thermometer className="h-3 w-3" aria-hidden="true" />
                <span className="capitalize">{key.replaceAll("_", " ")}</span>: {String(value)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Other possible conditions */}
      {others.length > 0 && (
        <div className="space-y-2">
          <p className="font-bold text-slate-800">Other possible conditions</p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {others.map((item) => (
              <li key={item.condition_code} className="flex items-center gap-3 px-3 py-2">
                <span className="flex-1 font-semibold text-slate-700">{item.condition_label}</span>
                <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full bg-indigo-400" style={{ width: `${Math.min(100, Math.max(4, Math.round(item.confidence * 100)))}%` }} />
                </span>
                <span className="w-9 text-right font-bold text-slate-500">{percentage(item.confidence)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
