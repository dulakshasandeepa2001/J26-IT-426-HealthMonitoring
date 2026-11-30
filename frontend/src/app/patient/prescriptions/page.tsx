"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, ChevronDown, ChevronUp, Download, FileText, Loader2, Pill, RefreshCw, Stethoscope } from "lucide-react";
import { PatientPageHeader } from "@/features/patient-portal/PatientShell";
import { fetchMyPrescriptions, type IssuedPrescription } from "@/features/patient-portal/patientApi";
import { downloadPrescriptionPdf } from "@/features/patient-portal/prescriptionPdf";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function PrescriptionCard({ item, open, onToggle }: { item: IssuedPrescription; open: boolean; onToggle: () => void }) {
  const [downloading, setDownloading] = useState(false);
  async function download() {
    setDownloading(true);
    try { await downloadPrescriptionPdf(item); } finally { setDownloading(false); }
  }
  return (
    <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-4 p-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/20">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-black tracking-tight text-slate-900">{item.diagnosis}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />{item.doctor.name}{item.doctor.hospital && ` · ${item.doctor.hospital}`}</span>
            <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{formatDate(item.issued_at)}</span>
            <span className="inline-flex items-center gap-1"><Pill className="h-3.5 w-3.5" aria-hidden="true" />{item.medicines.length} medicine{item.medicines.length === 1 ? "" : "s"}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onToggle} aria-expanded={open}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} {open ? "Hide" : "View"}
          </button>
          <button type="button" onClick={download} disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-purple-700 disabled:opacity-60">
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download PDF
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-5">
          <ol className="space-y-2">
            {item.medicines.map((medicine, index) => (
              <li key={`${medicine.name}-${index}`} className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                <p className="text-sm font-bold text-slate-900">{index + 1}. {medicine.name}</p>
                {[medicine.dosage, medicine.frequency, medicine.duration].some((value) => value?.trim()) && (
                  <p className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                    {[medicine.dosage, medicine.frequency, medicine.duration].filter((value) => value?.trim()).map((value) => (
                      <span key={value} className="rounded-lg bg-purple-50 px-2 py-0.5 font-semibold text-purple-800">{value}</span>
                    ))}
                  </p>
                )}
                {medicine.instructions?.trim() && <p className="mt-1.5 text-xs italic text-slate-500">{medicine.instructions}</p>}
              </li>
            ))}
          </ol>
          {item.advice.trim() && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              <p className="font-bold">Advice from your doctor</p>
              <p className="mt-1 leading-relaxed">{item.advice}</p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function MyPrescriptionsPage() {
  const [items, setItems] = useState<IssuedPrescription[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const fetchAll = useCallback(() => fetchMyPrescriptions()
    .then((data) => { setError(""); setItems(data); setOpenId((current) => current ?? data[0]?.id ?? null); })
    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load your prescriptions.")), []);

  useEffect(() => { void fetchAll(); }, [fetchAll]);
  const load = () => { void fetchAll(); };

  return (
    <>
      <PatientPageHeader
        title="My Prescriptions"
        description="Prescriptions your doctor approved for you. Download a PDF to take to the pharmacy."
        action={(
          <button type="button" onClick={load} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        )}
      />

      {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</p>}

      {items === null && !error ? (
        <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading your prescriptions…</div>
      ) : items && items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-slate-700">No prescriptions yet</p>
          <p className="mt-1 text-xs text-slate-500">When your doctor approves a prescription after your consultation, it appears here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items?.map((item) => (
            <PrescriptionCard key={item.id} item={item} open={openId === item.id} onToggle={() => setOpenId(openId === item.id ? null : item.id)} />
          ))}
        </div>
      )}
    </>
  );
}
