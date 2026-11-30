"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, BookMarked, ExternalLink, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { buttonStyle, Section } from "./PageFrame";

interface Source { title: string; url: string; verified: boolean }
interface DoseRule { min_age_months: number; max_age_months: number | null; min_weight_kg?: number | null; max_weight_kg?: number | null; text: string }
interface Interaction { with: string[]; severity: "block" | "warning"; note: string }
interface Medicine {
  name: string; products: string; route: string; role: string; allergy_groups: string[];
  min_age_months: number; max_age_months: number | null; dose_rules: DoseRule[];
  contraindications: string[]; cautions: string[]; interactions: Interaction[]; sources: Source[];
  condition_rules?: { condition: string; severity: "block" | "warning"; note: string }[];
}
const patientConditionLabel: Record<string, string> = {
  asthma_copd: "Asthma / COPD", pregnancy: "Pregnancy / breastfeeding", kidney_disease: "Kidney disease", liver_disease: "Liver disease",
};
interface Candidate { medicine: string; priority: 1 | 2 | 3; purpose: string; when: string }
interface Exclusion { class: string; severity: "block" | "warning"; reason: string; min_age_months?: number; max_age_months?: number }
interface Condition {
  label: string; candidates: Candidate[]; exclusions: Exclusion[]; not_recommended: string[];
  advice: string[]; red_flags: string[]; sources: Source[];
}
interface Formulary {
  version: string; status: string; disclaimer: string; content_hash: string;
  allergy_groups: Record<string, { label: string; terms: string[] }>;
  medicines: Record<string, Medicine>; conditions: Record<string, Condition>;
}

const priorityLabel = { 1: "First-line", 2: "Supportive / alternative", 3: "Optional" } as const;

function ageText(months: number | null | undefined) {
  if (months == null) return "";
  if (months === 0) return "birth";
  return months % 12 === 0 ? `${months / 12} y` : `${months} mo`;
}

function bandLabel(rule: DoseRule) {
  const age = rule.max_age_months == null
    ? `${ageText(rule.min_age_months)}+`
    : `${ageText(rule.min_age_months)} to under ${ageText(rule.max_age_months)}`;
  return age;
}

function SourceLinks({ sources }: { sources: Source[] }) {
  return (
    <span className="flex flex-wrap gap-2">
      {sources.map((source) => (
        <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 underline">
          {source.title} <ExternalLink className="h-3 w-3" aria-hidden="true" />
          {!source.verified && <span className="no-underline text-amber-700">(to verify)</span>}
        </a>
      ))}
    </span>
  );
}

export function SixConditionFormulary() {
  const [data, setData] = useState<Formulary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [condition, setCondition] = useState("influenza");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiRequest("/api/prescription/formulary/"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Formulary unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const active = data?.conditions[condition];

  return (
    <Section title="Six-condition formulary" icon={BookMarked}>
      {loading && <p role="status" className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading formulary…</p>}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
          <button type="button" className="ml-auto font-bold underline" onClick={load}>Retry</button>
        </div>
      )}
      {data && active && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 font-bold"><ShieldAlert className="h-4 w-4" aria-hidden="true" />Draft — pending medical advisor review</p>
              <p>{data.disclaimer}</p>
              <p className="font-mono text-[10px] text-amber-800">Version {data.version} · hash {data.content_hash.slice(0, 12)}</p>
            </div>
            <button type="button" className={buttonStyle} onClick={load} disabled={loading}><RefreshCw className="h-4 w-4" aria-hidden="true" />Reload</button>
          </div>

          <div role="tablist" aria-label="Condition" className="flex flex-wrap gap-2">
            {Object.entries(data.conditions).map(([code, item]) => (
              <button key={code} type="button" role="tab" aria-selected={code === condition} onClick={() => setCondition(code)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${code === condition ? "bg-purple-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {active.candidates.map((candidate) => {
              const med = data.medicines[candidate.medicine];
              return (
                <article key={candidate.medicine} className="rounded-2xl border border-slate-200 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{med.name}</h3>
                      <p className="text-slate-500">{med.role} · {med.route} · {med.products}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${candidate.priority === 1 ? "bg-emerald-100 text-emerald-800" : candidate.priority === 2 ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-700"}`}>
                      {priorityLabel[candidate.priority]}
                    </span>
                  </div>
                  <p className="mt-2 text-slate-700"><strong>Purpose:</strong> {candidate.purpose}. <strong>When:</strong> {candidate.when}.</p>
                  <div className="mt-2">
                    <p className="font-semibold text-slate-600">Dose by age / weight</p>
                    <ul className="mt-1 space-y-0.5">
                      {med.dose_rules.map((rule, index) => (
                        <li key={index} className="text-slate-700"><span className="font-mono text-[11px] text-purple-800">{bandLabel(rule)}</span> — {rule.text}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <p><strong>Exclude if allergic to:</strong> {med.allergy_groups.length ? med.allergy_groups.map((g) => data.allergy_groups[g]?.label ?? g).join("; ") : "No allergy group"}</p>
                    <p><strong>Minimum age:</strong> {ageText(med.min_age_months) || "birth"}{med.max_age_months != null && ` · up to ${ageText(med.max_age_months)}`}</p>
                  </div>
                  {[...med.contraindications, ...med.cautions].length > 0 && (
                    <p className="mt-2 text-slate-600"><strong>Contraindications / cautions:</strong> {[...med.contraindications, ...med.cautions].join("; ")}</p>
                  )}
                  {(med.condition_rules ?? []).length > 0 && (
                    <ul className="mt-2 space-y-0.5" aria-label={`${med.name} patient condition rules`}>
                      {med.condition_rules!.map((rule) => (
                        <li key={rule.condition} className={rule.severity === "block" ? "text-rose-700" : "text-amber-800"}>
                          <strong>{patientConditionLabel[rule.condition] ?? rule.condition} ({rule.severity === "block" ? "avoid" : "caution"}):</strong> {rule.note}
                        </li>
                      ))}
                    </ul>
                  )}
                  {med.interactions.length > 0 && (
                    <ul className="mt-2 space-y-0.5">
                      {med.interactions.map((item, index) => (
                        <li key={index} className={item.severity === "block" ? "text-rose-700" : "text-amber-800"}>
                          <strong>{item.severity === "block" ? "Do not combine" : "Interaction"}:</strong> {item.with.slice(0, 5).join(", ")}{item.with.length > 5 ? "…" : ""} — {item.note}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2"><SourceLinks sources={med.sources} /></div>
                </article>
              );
            })}
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
              <p className="font-bold">Avoid for {active.label}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {active.exclusions.map((item, index) => (
                  <li key={index}>{item.reason}{item.severity === "warning" ? " (warning)" : ""}</li>
                ))}
                {active.not_recommended.map((item) => <li key={item}>{item}</li>)}
                {active.exclusions.length === 0 && active.not_recommended.length === 0 && <li>None listed</li>}
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 p-3 text-xs text-slate-700">
              <p className="font-bold">Advice</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">{active.advice.map((item) => <li key={item}>{item}</li>)}</ul>
              <p className="mt-2 font-bold text-rose-800">Red flags — refer urgently</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">{active.red_flags.map((item) => <li key={item}>{item}</li>)}</ul>
              <div className="mt-2"><SourceLinks sources={active.sources} /></div>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
