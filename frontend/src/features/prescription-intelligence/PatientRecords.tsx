"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp, FileText, Loader2, Pill, Search, ShieldAlert, Stethoscope, User } from "lucide-react";
import {
  fetchIssuedPrescriptions, fetchPatientContexts, fetchPatients,
  type IssuedPrescription, type PatientContext, type RegisteredPatient,
} from "./prescriptionApi";

/**
 * One place for a patient's record: what was reviewed at their visits (allergies, current
 * medicines, conditions, weight) and every prescription sent to them. Replaces the former
 * "Prescription Records" (screening drafts) and "Patient Medication History" (sample data) pages.
 */
type Issued = IssuedPrescription & { patient_id: number };

const CONDITIONS: Record<string, string> = {
  asthma_copd: "Asthma / COPD", pregnancy: "Pregnancy / breastfeeding", kidney_disease: "Kidney disease", liver_disease: "Liver disease",
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function listText(status: string | undefined, items: string[] | undefined, none: string) {
  if (status === "confirmed" && items?.length) return items.join(", ");
  if (status === "none") return none;
  return "Not reviewed yet";
}

function PrescriptionItem({ item, open, onToggle }: { item: Issued; open: boolean; onToggle: () => void }) {
  return (
    <li className="rounded-2xl border border-slate-200 bg-white">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-700"><FileText className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900">{item.diagnosis}</span>
          <span className="flex flex-wrap gap-x-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />{formatDate(item.issued_at)}</span>
            <span className="inline-flex items-center gap-1"><Stethoscope className="h-3 w-3" />{/^dr\b/i.test(item.doctor.name) ? item.doctor.name : `Dr. ${item.doctor.name}`}</span>
            <span className="inline-flex items-center gap-1"><Pill className="h-3 w-3" />{item.medicines.length} medicine{item.medicines.length === 1 ? "" : "s"}</span>
          </span>
        </span>
        {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>
      {open && (
        <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
          {item.medicines.map((medicine, index) => (
            <div key={`${medicine.name}-${index}`} className="text-xs">
              <p className="font-bold text-slate-800">{index + 1}. {medicine.name}</p>
              <p className="text-slate-600">{[medicine.dosage, medicine.frequency, medicine.duration].filter((v) => v?.trim()).join(" · ")}</p>
              {medicine.instructions?.trim() && <p className="italic text-slate-500">{medicine.instructions}</p>}
            </div>
          ))}
          {item.advice.trim() && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900"><strong>Advice:</strong> {item.advice}</p>}
        </div>
      )}
    </li>
  );
}

export default function PatientRecords() {
  const [patients, setPatients] = useState<RegisteredPatient[] | null>(null);
  const [contexts, setContexts] = useState<PatientContext[]>([]);
  const [issued, setIssued] = useState<Issued[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchPatients(), fetchPatientContexts(), fetchIssuedPrescriptions()])
      .then(([patientList, contextList, issuedList]) => {
        setPatients(patientList); setContexts(contextList); setIssued(issuedList);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load patient records."));
  }, []);

  // Patients with the most recent prescription first.
  const lastIssued = useMemo(() => {
    const map = new Map<number, string>();
    issued.forEach((item) => { if (!map.has(item.patient_id)) map.set(item.patient_id, item.issued_at); });
    return map;
  }, [issued]);
  const filtered = useMemo(() => (patients ?? [])
    .filter((p) => `${p.display_name} ${p.username} ${p.id}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (lastIssued.get(b.id) ?? "").localeCompare(lastIssued.get(a.id) ?? "") || a.display_name.localeCompare(b.display_name)),
  [patients, query, lastIssued]);

  const selected = filtered.find((p) => p.id === selectedId) ?? filtered[0] ?? null;
  const context = contexts.find((c) => c.patient === selected?.id);
  const history = issued.filter((item) => item.patient_id === selected?.id);
  const conditionValues = (context?.provenance.clinical_conditions as { values?: Record<string, string> } | undefined)?.values ?? {};
  const conditions = Object.entries(conditionValues).filter(([, v]) => v === "yes").map(([k]) => CONDITIONS[k] ?? k);
  const lastReviewed = context?.provenance.last_reviewed_at;

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900">Patient Records</h1>
        <p className="mt-1 text-sm text-slate-500">Allergies, current medicines and every prescription sent to your patients.</p>
      </div>
      {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</p>}

      {patients === null && !error ? (
        <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading patient records…</p>
      ) : patients && patients.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          No patients yet. Patients appear here after you open them from your live queue in the Consultation Room.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Patient list */}
          <aside className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search patients" aria-label="Search patients"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-purple-500 focus:outline-none" />
            </div>
            <ul className="max-h-[60vh] space-y-1.5 overflow-y-auto">
              {filtered.map((p) => {
                const active = p.id === selected?.id;
                const count = issued.filter((item) => item.patient_id === p.id).length;
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => { setSelectedId(p.id); setOpenId(null); }} aria-current={active ? "true" : undefined}
                      className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition ${active ? "border-purple-200 bg-purple-50" : "border-transparent hover:bg-slate-50"}`}>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-xs font-bold text-white">
                        {(p.display_name || p.username).charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-900">{p.display_name}</span>
                        <span className="block text-[11px] text-slate-500">Patient #{p.id}{p.age_years != null ? ` · ${p.age_years} yrs` : ""}</span>
                      </span>
                      {count > 0 && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-700">{count} Rx</span>}
                    </button>
                  </li>
                );
              })}
              {filtered.length === 0 && <li className="py-6 text-center text-xs text-slate-500">No patients match your search.</li>}
            </ul>
          </aside>

          {/* Selected patient */}
          {selected && (
            <section className="space-y-5 lg:col-span-8">
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-4 bg-gradient-to-r from-purple-50 via-indigo-50/60 to-white px-5 py-4">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white"><User className="h-6 w-6" /></span>
                  <div>
                    <h2 className="text-lg font-black text-slate-900">{selected.display_name}</h2>
                    <p className="text-xs text-slate-500">
                      Patient #{selected.id}
                      {selected.age_years != null && ` · ${selected.age_years} years`}
                      {selected.gender && ` · ${selected.gender[0].toUpperCase()}${selected.gender.slice(1)}`}
                      {lastReviewed && ` · Last reviewed ${formatDate(String(lastReviewed))}`}
                    </p>
                  </div>
                </div>
                <dl className="grid grid-cols-1 gap-px bg-slate-100 sm:grid-cols-2">
                  <div className="bg-white px-5 py-3">
                    <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-600"><ShieldAlert className="h-3 w-3" /> Allergies</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{listText(context?.allergy_status, context?.allergies, "No known allergies")}</dd>
                  </div>
                  <div className="bg-white px-5 py-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current medicines</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{listText(context?.medicine_status, context?.current_medicines, "None")}</dd>
                  </div>
                  <div className="bg-white px-5 py-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Conditions</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{conditions.length ? conditions.join(", ") : context ? "None recorded" : "Not reviewed yet"}</dd>
                  </div>
                  <div className="bg-white px-5 py-3">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Weight</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{context?.weight ? `${Number(context.weight)} kg` : "Not recorded"}</dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-slate-900">
                  <FileText className="h-4 w-4 text-purple-600" /> Prescriptions ({history.length})
                </h3>
                {history.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">No prescriptions have been sent to this patient yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {history.map((item) => (
                      <PrescriptionItem key={item.id} item={item} open={openId === item.id} onToggle={() => setOpenId(openId === item.id ? null : item.id)} />
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
