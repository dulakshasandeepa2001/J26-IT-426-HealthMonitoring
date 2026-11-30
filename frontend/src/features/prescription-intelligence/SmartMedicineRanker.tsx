"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle, AlertTriangle, Ban, CheckCircle, ChevronDown, ChevronUp, HelpCircle, Plus,
  RefreshCw, Scale, ShieldAlert, ShieldCheck, Sparkles, X,
} from "lucide-react";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { apiRequest } from "@/lib/api";

// ─── Screening API types (clinical_formulary.views.MedicineScreeningView) ─────
export type Severity = "block" | "warning" | "info" | "ok";
export type CheckName = "allergy" | "dose" | "disease" | "conditions" | "interactions" | "duplicates";
export interface ScreeningFinding { check: CheckName; severity: Severity; message: string; evidence?: string }
export interface PadEntry { dosage: string; frequency: string; duration: string; instructions: string }
export interface ScreeningResult {
  input: string; medicine: string | null; name: string; route: string | null; role: string | null; products: string | null;
  candidate: { priority: 1 | 2 | 3; purpose: string; when: string } | null;
  status: "ok" | "caution" | "blocked" | "unrecognised"; needs_weight: boolean;
  pad_entry: PadEntry | null; overridable: boolean; rank?: number;
  checks: Record<CheckName, Severity | "not_applicable">; findings: ScreeningFinding[];
}
export interface ScreeningResponse {
  formulary: { version: string; status: string; content_hash: string }; disclaimer: string;
  status: "ok" | "unsupported";
  diagnosis: { code: string | null; label: string | null; supported: boolean };
  patient: {
    age_months: number | null; weight_kg: number | null;
    weight_source: "this_visit" | "earlier_visit" | "entered_for_screening" | null;
    allergy_status: string; allergies: string[]; medicine_status: string; current_medicines: string[];
    conditions: Record<string, "yes" | "no" | "unknown">;
  };
  results: ScreeningResult[];
  summary: Record<"ok" | "caution" | "blocked" | "unrecognised", number>;
  guidance: { advice: string[]; red_flags: string[]; not_recommended: string[] } | null;
}
export interface OverrideRecord { reason: string; blockedBy: string[]; at: string }

export function screenMedicines(consultationId: string, body: { medicines?: string[]; selected?: string[]; weight_kg?: number | null }, signal?: AbortSignal) {
  // Read-only request: reuse the session CSRF token to save a round trip.
  return apiRequest(`/api/prescription/consultations/${consultationId}/medicine-screening/`,
    { method: "POST", body: JSON.stringify(body), signal }, "reuse") as Promise<ScreeningResponse>;
}

const CHECK_LABELS: Record<CheckName, string> = {
  allergy: "Allergy", dose: "Age & dose", disease: "Diagnosis", conditions: "Conditions",
  interactions: "Interactions", duplicates: "Duplicates",
};
const CONDITION_LABELS: Record<string, string> = {
  asthma_copd: "Asthma / COPD", pregnancy: "Pregnancy / breastfeeding", kidney_disease: "Kidney disease", liver_disease: "Liver disease",
};
const PRIORITY = { 1: "First-line", 2: "Supportive / alternative", 3: "Optional" } as const;
const STATUS_STYLE = {
  ok: { label: "No problems found", pill: "bg-emerald-100 text-emerald-800 border-emerald-200", card: "border-emerald-200" },
  caution: { label: "Review warnings", pill: "bg-amber-100 text-amber-900 border-amber-200", card: "border-amber-200" },
  blocked: { label: "Blocked", pill: "bg-rose-100 text-rose-800 border-rose-200", card: "border-rose-200 bg-rose-50/30" },
  unrecognised: { label: "Not in formulary", pill: "bg-slate-100 text-slate-700 border-slate-200", card: "border-slate-200" },
} as const;
const CHIP_STYLE: Record<Severity | "not_applicable", string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800", info: "border-sky-200 bg-sky-50 text-sky-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900", block: "border-rose-300 bg-rose-50 text-rose-800",
  not_applicable: "border-slate-200 bg-slate-50 text-slate-400",
};
const MIN_REASON = 10;

function ageText(months: number | null) {
  if (months == null) return "Not recorded";
  return months >= 24 ? `${Math.floor(months / 12)} years` : `${months} months`;
}

function CheckChips({ result }: { result: ScreeningResult }) {
  return (
    <div className="flex flex-wrap gap-1" aria-label={`${result.name} safety checks`}>
      {(Object.keys(CHECK_LABELS) as CheckName[]).map((check) => {
        const severity = result.checks[check];
        const mark = severity === "ok" ? "✓" : severity === "block" ? "✕" : severity === "warning" ? "!" : severity === "info" ? "i" : "–";
        return (
          <span key={check} className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${CHIP_STYLE[severity]}`} title={`${CHECK_LABELS[check]}: ${severity}`}>
            {mark} {CHECK_LABELS[check]}
          </span>
        );
      })}
    </div>
  );
}

/** The explainable part: every check that ran, with the reason, grouped by check. */
function WhyPanel({ result }: { result: ScreeningResult }) {
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 text-[11px]" data-testid={`why-${result.medicine ?? result.input}`}>
      {result.candidate && (
        <p className="text-slate-700"><strong>Why it is listed:</strong> {result.candidate.purpose} ({PRIORITY[result.candidate.priority]}). <em>When:</em> {result.candidate.when}.</p>
      )}
      {(Object.keys(CHECK_LABELS) as CheckName[]).map((check) => {
        const items = result.findings.filter((f) => f.check === check);
        if (!items.length) return null;
        return (
          <div key={check}>
            <p className="font-bold text-slate-800">{CHECK_LABELS[check]}</p>
            <ul className="ml-3 list-disc space-y-0.5">
              {items.map((f, i) => (
                <li key={i} className={f.severity === "block" ? "text-rose-800" : f.severity === "warning" ? "text-amber-900" : "text-slate-600"}>
                  {f.message}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {result.products && <p className="text-slate-500"><strong>Products:</strong> {result.products}</p>}
    </div>
  );
}

interface SmartMedicineRankerProps {
  consultationId: string;
  padMedicineNames: string[];
  disabled?: boolean;
  onAdd: (result: ScreeningResult, override?: OverrideRecord) => void;
  /** Take an added medicine off the prescription again. */
  onRemove?: (result: ScreeningResult) => void;
}

export function SmartMedicineRanker({ consultationId, padMedicineNames, disabled = false, onAdd, onRemove }: SmartMedicineRankerProps) {
  const [weightText, setWeightText] = useState("");
  const [weightOverride, setWeightOverride] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);
  const selected = useMemo(() => padMedicineNames.map((n) => n.trim()).filter(Boolean), [padMedicineNames]);
  const requestKey = JSON.stringify([consultationId, selected, weightOverride, refresh]);
  const [response, setResponse] = useState<{ key: string; data?: ScreeningResponse; error?: string } | null>(null);
  const [openWhy, setOpenWhy] = useState<string | null>(null);
  const [overrideFor, setOverrideFor] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState("");
  const [showGuidance, setShowGuidance] = useState(false);

  // Depends only on the request key string: the pad passes a new array on every render.
  useEffect(() => {
    const controller = new AbortController();
    const [id, names, weight] = JSON.parse(requestKey) as [string, string[], number | null, number];
    screenMedicines(id, { selected: names, ...(weight != null ? { weight_kg: weight } : {}) }, controller.signal)
      .then((data) => setResponse({ key: requestKey, data }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setResponse({ key: requestKey, error: err instanceof Error ? err.message : "Screening is unavailable." });
      });
    return () => controller.abort();
  }, [requestKey]);

  const current = response?.key === requestKey ? response : null;
  // Keep showing the previous list while a re-screen (after a pad change) is in flight.
  const data = current?.data ?? response?.data;
  const loading = !current;
  const error = current?.error;
  const inPad = (result: ScreeningResult) => padMedicineNames.some((name) => {
    const n = name.toLowerCase();
    return n.includes(result.name.toLowerCase()) || (!!result.medicine && n.includes(result.medicine.replace(/_/g, " ")));
  });
  const weightNumber = Number(weightText);
  const weightValid = weightText.trim() !== "" && Number.isFinite(weightNumber) && weightNumber >= 0.5 && weightNumber <= 300;
  const usable = data?.results.filter((r) => r.status !== "blocked") ?? [];
  const blocked = data?.results.filter((r) => r.status === "blocked") ?? [];
  const needsWeight = usable.some((r) => r.needs_weight);
  const conditionsYes = data ? Object.entries(data.patient.conditions).filter(([, v]) => v === "yes").map(([k]) => CONDITION_LABELS[k] ?? k) : [];

  function confirmOverride(result: ScreeningResult) {
    const reason = overrideReason.trim();
    if (reason.length < MIN_REASON) return;
    onAdd(result, {
      reason, at: new Date().toISOString(),
      blockedBy: result.findings.filter((f) => f.severity === "block").map((f) => f.message),
    });
    setOverrideFor(null);
    setOverrideReason("");
  }

  function card(result: ScreeningResult) {
    const key = result.medicine ?? result.input;
    const style = STATUS_STYLE[result.status];
    const added = inPad(result);
    const warnings = result.findings.filter((f) => f.severity === "warning" || f.severity === "block");
    return (
      <article key={key} className={`rounded-2xl border bg-white p-4 shadow-sm ${style.card}`} data-testid={`rank-card-${key}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            {result.rank != null && result.status !== "blocked" && (
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 text-[11px] font-black text-white">{result.rank}</span>
            )}
            <div>
              <h4 className="text-sm font-bold text-slate-900">{result.name}</h4>
              <p className="text-[11px] font-semibold text-purple-700">
                {result.role}{result.candidate && <> · {PRIORITY[result.candidate.priority]} · {result.candidate.purpose}</>}
              </p>
            </div>
          </div>
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${style.pill}`}>{style.label}</span>
        </div>

        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
          {result.pad_entry ? (
            <p data-testid={`dose-${key}`}><strong>Dose:</strong> {result.pad_entry.dosage} · {result.pad_entry.frequency} · {result.pad_entry.duration}</p>
          ) : result.needs_weight ? (
            <p className="font-semibold text-amber-800"><Scale className="mr-1 inline h-3.5 w-3.5" />Dose depends on weight. Enter the weight above to calculate it.</p>
          ) : (
            <p className="text-slate-500">No calculated dose (see Why?).</p>
          )}
        </div>

        <div className="mt-2.5"><CheckChips result={result} /></div>

        {warnings.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-[11px]">
            {warnings.map((f, i) => (
              <li key={i} className={f.severity === "block" ? "text-rose-800" : "text-amber-900"}>
                {f.severity === "block" ? <Ban className="mr-1 inline h-3 w-3" /> : <AlertTriangle className="mr-1 inline h-3 w-3" />}{f.message}
              </li>
            ))}
          </ul>
        )}

        <button type="button" className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline"
          aria-expanded={openWhy === key} onClick={() => setOpenWhy(openWhy === key ? null : key)}>
          <HelpCircle className="h-3.5 w-3.5" /> Why? {openWhy === key ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
        {openWhy === key && <WhyPanel result={result} />}

        <div className="mt-3 border-t border-slate-100 pt-3">
          {added ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-50 py-1.5 text-[11px] font-bold text-emerald-700">
                <CheckCircle className="h-3.5 w-3.5" /> On the prescription
              </span>
              {onRemove && (
                <button type="button" disabled={disabled} onClick={async () => {
                  const ok = await confirmAction({
                    title: `Remove ${result.name}?`,
                    message: "It will be taken off the prescription. You can add it again from this list.",
                    confirmLabel: "Remove",
                    kind: "delete",
                  });
                  if (ok) onRemove(result);
                }}
                  aria-label={`Remove ${result.name} from the prescription`}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50">
                  <X className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </div>
          ) : result.status !== "blocked" ? (
            <button type="button" disabled={disabled} onClick={() => onAdd(result)}
              className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-purple-200 bg-purple-50/70 py-1.5 text-[11px] font-bold text-purple-900 transition hover:bg-purple-100 disabled:opacity-50">
              <Plus className="h-3.5 w-3.5" /> {result.status === "caution" ? "Add to prescription (warnings noted)" : "Add to prescription"}
            </button>
          ) : !result.overridable ? (
            <p className="flex items-center justify-center gap-1 rounded-xl bg-rose-100 py-1.5 text-[11px] font-bold text-rose-800">
              <ShieldAlert className="h-3.5 w-3.5" /> Allergy: cannot be prescribed or overridden
            </p>
          ) : overrideFor === key ? (
            <div className="space-y-2">
              <label htmlFor={`override-${key}`} className="block text-[11px] font-bold text-rose-900">Reason for overriding the block (required)</label>
              <textarea id={`override-${key}`} rows={2} maxLength={500} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)}
                className="w-full rounded-lg border border-rose-200 p-2 text-[11px] focus:border-rose-400 focus:outline-none"
                placeholder="e.g. Specialist advised; benefits outweigh risk; monitoring arranged" />
              <div className="flex gap-2">
                <button type="button" disabled={disabled || overrideReason.trim().length < MIN_REASON} onClick={() => confirmOverride(result)}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50">Override and add</button>
                <button type="button" onClick={() => { setOverrideFor(null); setOverrideReason(""); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold">Cancel</button>
              </div>
              {overrideReason.trim().length < MIN_REASON && <p className="text-[10px] text-rose-700">Write at least {MIN_REASON} characters.</p>}
            </div>
          ) : (
            <button type="button" disabled={disabled} onClick={() => { setOverrideFor(key); setOverrideReason(""); }}
              className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-50">
              Override with a reason…
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/50 p-6 shadow-sm print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-indigo-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-sm"><Sparkles className="h-4 w-4" /></span>
            <h3 className="text-sm font-black tracking-tight text-slate-900">Safety-screened medicine ranking</h3>
            {data && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900" title={data.disclaimer}>
              Formulary {data.formulary.status === "pending_advisor_review" ? "draft · pending advisor review" : data.formulary.status}
            </span>}
          </div>
          <p className="text-[11px] text-slate-500">
            Candidates for <strong className="text-purple-900">{data?.diagnosis.label ?? "the confirmed diagnosis"}</strong>, each checked for allergy, age &amp; dose, diagnosis exclusions, medical conditions, interactions and duplicates. Usable medicines are listed first by guideline priority.
          </p>
        </div>
        <button type="button" onClick={() => setRefresh((v) => v + 1)} disabled={loading}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Re-check
        </button>
      </div>

      {data && (
        <dl className="mt-4 grid gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-[11px] sm:grid-cols-2 lg:grid-cols-5" aria-label="Patient facts used for screening">
          <div><dt className="font-bold text-slate-500">Age</dt><dd>{ageText(data.patient.age_months)}</dd></div>
          <div><dt className="font-bold text-slate-500">Weight</dt><dd>{data.patient.weight_kg != null ? `${data.patient.weight_kg} kg` : "Not recorded"}
            {data.patient.weight_source === "earlier_visit" && " (earlier visit)"}{data.patient.weight_source === "entered_for_screening" && " (entered here)"}</dd></div>
          <div><dt className="font-bold text-slate-500">Allergies</dt><dd>{data.patient.allergy_status === "confirmed" ? data.patient.allergies.join(", ") : data.patient.allergy_status === "none" ? "None (confirmed)" : "Not established"}</dd></div>
          <div><dt className="font-bold text-slate-500">Current medicines</dt><dd>{data.patient.medicine_status === "confirmed" ? data.patient.current_medicines.join(", ") : data.patient.medicine_status === "none" ? "None (confirmed)" : "Not established"}</dd></div>
          <div><dt className="font-bold text-slate-500">Conditions</dt><dd>{conditionsYes.length ? conditionsYes.join(", ") : "None confirmed"}</dd></div>
        </dl>
      )}

      {(needsWeight || weightOverride != null) && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[11px]">
          <div>
            <label htmlFor="screening-weight" className="block font-bold text-amber-950">Weight (kg) for weight-based doses</label>
            <input id="screening-weight" type="number" min="0.5" max="300" step="0.1" inputMode="decimal" value={weightText}
              onChange={(e) => setWeightText(e.target.value)} className="mt-1 w-32 rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs" />
          </div>
          <button type="button" disabled={!weightValid} onClick={() => setWeightOverride(weightNumber)}
            className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white disabled:opacity-50">Calculate doses</button>
          <p className="text-amber-900">Used for this screening only. A child&apos;s weight is recorded in Step 1.</p>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}
        </div>
      )}
      {loading && !data && <p className="mt-4 text-xs font-semibold text-purple-700">Screening medicines…</p>}
      {data?.status === "unsupported" && (
        <p role="status" className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
          &quot;{data.diagnosis.label}&quot; is outside the supported conditions, so there is no ranked list. Add medicines manually on the prescription pad.
        </p>
      )}

      {data && data.results.length > 0 && (
        <>
          <p className="mt-4 flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> {data.summary.ok} without problems · {data.summary.caution} with warnings · {data.summary.blocked} blocked
          </p>
          <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">{usable.map(card)}</div>
          {blocked.length > 0 && (
            <section className="mt-5" aria-label="Blocked medicines">
              <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-rose-900"><Ban className="h-4 w-4" /> Blocked for this patient ({blocked.length})</h4>
              <p className="mt-0.5 text-[11px] text-rose-800">Allergy blocks cannot be overridden. Other blocks can be overridden only with a written reason, which is kept with the prescription.</p>
              <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">{blocked.map(card)}</div>
            </section>
          )}
        </>
      )}

      {data?.guidance && (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-3 text-[11px]">
          <button type="button" className="flex w-full items-center justify-between font-bold text-slate-800" aria-expanded={showGuidance} onClick={() => setShowGuidance(!showGuidance)}>
            Advice, red flags and medicines not recommended {showGuidance ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {showGuidance && (
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <div><p className="font-bold text-slate-600">Advice</p><ul className="ml-3 list-disc">{data.guidance.advice.map((a) => <li key={a}>{a}</li>)}</ul></div>
              <div><p className="font-bold text-rose-700">Red flags (return urgently)</p><ul className="ml-3 list-disc">{data.guidance.red_flags.map((a) => <li key={a}>{a}</li>)}</ul></div>
              <div><p className="font-bold text-slate-600">Not recommended</p><ul className="ml-3 list-disc">{data.guidance.not_recommended.length ? data.guidance.not_recommended.map((a) => <li key={a}>{a}</li>) : <li>None listed</li>}</ul></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
