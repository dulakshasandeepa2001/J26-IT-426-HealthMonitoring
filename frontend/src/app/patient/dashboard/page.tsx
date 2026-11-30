"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, CalendarDays, Download, FileText, HeartPulse, Loader2, Pill, Radar, Radio, RefreshCw,
  ShieldAlert, Sparkles, Stethoscope, User,
} from "lucide-react";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { usePatient } from "@/features/patient-portal/PatientContext";
import {
  CONDITION_LABELS, cancelAppointment, fetchLiveQueue, fetchMyPrescriptions,
  type IssuedPrescription, type LiveAppointment,
} from "@/features/patient-portal/patientApi";
import { downloadPrescriptionPdf } from "@/features/patient-portal/prescriptionPdf";

function formatDate(value: string) {
  return new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** The patient's own record, as their doctor last reviewed it. Missing details are shown as missing. */
function HealthIdentity() {
  const { user, profile, profileError } = usePatient();
  const gender = profile?.gender ? profile.gender[0].toUpperCase() + profile.gender.slice(1) : "Not recorded";
  const facts = [
    { label: "Age", value: profile?.age_years != null ? `${profile.age_years} years` : "Not recorded" },
    { label: "Gender", value: gender },
    { label: "Date of birth", value: profile?.birthday ? formatDate(profile.birthday) : "Not recorded" },
    { label: "Weight", value: profile?.weight_kg != null ? `${profile.weight_kg} kg` : "Not recorded" },
  ];
  const allergyText = !profile || profile.allergy_status === "unknown" ? null : profile.allergy_status === "none" ? "No known allergies" : null;

  return (
    <section className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-600/20">
          <User className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-xl font-black text-slate-900">{profile?.name ?? user?.username}</h2>
          {user && <p className="text-xs font-semibold text-purple-700">Patient ID: PAT-{String(user.id).padStart(4, "0")}</p>}
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3">
        {facts.map(({ label, value }) => (
          <div key={label} className="rounded-2xl bg-slate-50 px-3.5 py-2.5">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</dt>
            <dd className={`mt-0.5 text-sm font-bold ${value === "Not recorded" ? "text-slate-400" : "text-slate-800"}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 space-y-2">
        <div className="rounded-2xl border border-rose-100 bg-rose-50/60 px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" /> Allergies
          </p>
          {profile?.allergy_status === "confirmed" && profile.allergies.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {profile.allergies.map((allergy) => (
                <span key={allergy} className="rounded-lg border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">{allergy}</span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-600">{allergyText ?? "Not recorded yet. Your doctor confirms this at your visit."}</p>
          )}
        </div>
        {profile && (profile.current_medicines.length > 0 || profile.conditions.length > 0) && (
          <div className="rounded-2xl border border-slate-200 px-3.5 py-3 text-xs text-slate-700">
            {profile.current_medicines.length > 0 && <p><strong>Current medicines:</strong> {profile.current_medicines.join(", ")}</p>}
            {profile.conditions.length > 0 && <p className="mt-1"><strong>Conditions:</strong> {profile.conditions.map((c) => CONDITION_LABELS[c] ?? c).join(", ")}</p>}
          </div>
        )}
        {profileError && <p className="text-[11px] text-amber-700">{profileError}</p>}
      </div>
    </section>
  );
}

function LiveQueue() {
  const { user } = usePatient();
  const username = user?.username ?? "";
  const [live, setLive] = useState<LiveAppointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  const refresh = useCallback(() => {
    if (!username) return;
    setLoading(true);
    fetchLiveQueue(username).then(setLive).catch(() => {}).finally(() => setLoading(false));
  }, [username]);

  useEffect(() => {
    if (!username) return;
    let active = true;
    const load = () => fetchLiveQueue(username).then((data) => { if (active) setLive(data); }).catch(() => {}).finally(() => { if (active) setLoading(false); });
    load();
    const interval = window.setInterval(load, 12000);
    return () => { active = false; window.clearInterval(interval); };
  }, [username]);

  async function cancel() {
    if (!live) return;
    const ok = await confirmAction({
      title: "Cancel this appointment?",
      message: "Your token will be released and you will leave the queue.",
      confirmLabel: "Cancel appointment", cancelLabel: "Keep it", kind: "delete",
    });
    if (!ok) return;
    setCancelling(true);
    try { await cancelAppointment(live.id); refresh(); } catch (err) {
      window.alert(err instanceof Error ? err.message : "Failed to cancel the appointment.");
    } finally { setCancelling(false); }
  }

  const serving = live?.status === "serving";
  return (
    <section className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-purple-700 via-indigo-700 to-purple-900 p-6 text-white shadow-xl shadow-purple-900/15 sm:p-8 lg:col-span-7" data-theme-native>
      <div className="pointer-events-none absolute right-0 top-0 h-80 w-80 rounded-full bg-white/5 blur-3xl" />
      <div className="relative">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-200">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" /></span>
            Live clinic queue
            <button type="button" onClick={refresh} disabled={loading} title="Refresh" className="ml-1 rounded-lg bg-white/10 p-1 hover:bg-white/20">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </p>
          <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
            {!live ? "No active token" : serving ? "It's your turn" : live.status === "completed" ? "Consultation completed" : "In the queue"}
          </span>
        </div>

        {serving && (
          <p className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-400 p-3.5 text-xs font-black text-emerald-950 shadow-lg">
            <Radio className="h-4 w-4 shrink-0" /> The doctor is calling your token ({live?.my_token}). Please go to the consultation room.
          </p>
        )}

        <div className="my-6 grid grid-cols-1 gap-4 text-center sm:grid-cols-3 sm:text-left">
          {[
            { label: "Your token", value: live ? live.my_token : "#--", note: live ? (serving ? "In the room now" : `Turn in ~${live.estimated_wait_minutes} min`) : "No token booked", accent: "text-white" },
            { label: "Now serving", value: live?.current_serving_token ?? "—", note: live ? `${live.patients_ahead} patients ahead of you` : "Book a token to join", accent: "text-amber-300" },
            { label: "Est. wait", value: live ? `${live.estimated_wait_minutes} min` : "—", note: live ? "About 8 min per patient" : " ", accent: "text-white" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
              <p className="text-[11px] font-bold uppercase tracking-wider text-purple-200">{item.label}</p>
              <p className={`text-3xl font-black ${item.accent}`}>{item.value}</p>
              <p className="mt-1 text-[11px] text-purple-200">{item.note}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20"><Stethoscope className="h-4 w-4" /></span>
          {live ? (
            <div><p className="font-bold">{live.doctor_name}</p><p className="text-[11px] text-purple-200">{live.hospital_name} · {live.appointment_date}</p></div>
          ) : (
            <div><p className="font-bold">No appointment today</p><p className="text-[11px] text-purple-200">Choose a doctor to book a queue token</p></div>
          )}
        </div>
        {live ? (
          live.status === "booked" && (
            <button type="button" onClick={cancel} disabled={cancelling}
              className="rounded-xl border border-rose-300/50 bg-rose-500/30 px-3.5 py-2 font-bold text-rose-100 hover:bg-rose-500/50 disabled:opacity-60">
              {cancelling ? "Cancelling…" : "Cancel token"}
            </button>
          )
        ) : (
          <Link href="/patient/appointments" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-extrabold text-purple-900 hover:bg-purple-50">
            Book a token <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </section>
  );
}

function LatestPrescription() {
  const [items, setItems] = useState<IssuedPrescription[] | null>(null);
  const [downloading, setDownloading] = useState(false);
  useEffect(() => { fetchMyPrescriptions().then(setItems).catch(() => setItems([])); }, []);
  const latest = items?.[0];

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-slate-900">
          <FileText className="h-4 w-4 text-purple-600" /> Latest prescription
        </h2>
        <Link href="/patient/prescriptions" className="inline-flex items-center gap-0.5 text-xs font-bold text-purple-700 hover:underline">
          All prescriptions <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {items === null ? (
        <p className="flex items-center gap-2 pt-4 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
      ) : !latest ? (
        <p className="pt-4 text-xs text-slate-500">No prescriptions yet. After your consultation, the prescription your doctor approves appears here.</p>
      ) : (
        <div className="pt-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-lg font-black text-slate-900">{latest.diagnosis}</p>
              <p className="text-xs text-slate-500">{latest.doctor.name} · {formatDate(latest.issued_at)}</p>
            </div>
            <button type="button" disabled={downloading}
              onClick={async () => { setDownloading(true); try { await downloadPrescriptionPdf(latest); } finally { setDownloading(false); } }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-60">
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download PDF
            </button>
          </div>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {latest.medicines.map((medicine, index) => (
              <li key={`${medicine.name}-${index}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                <Pill className="h-3 w-3 text-purple-600" /> {medicine.name}{medicine.dosage && <span className="font-normal text-slate-500">· {medicine.dosage}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const QUICK_LINKS = [
  { href: "/patient/appointments", label: "Book an appointment", note: "Find a doctor and get a token", icon: CalendarDays },
  { href: "/patient/medications", label: "Medication schedule", note: "Track today's doses", icon: HeartPulse },
  { href: "/patient/outbreak-radar", label: "Outbreak radar", note: "Alerts near you", icon: Radar },
  { href: "/patient/symptom-checker", label: "AI symptom checker", note: "Check symptoms before a visit", icon: Sparkles },
];

export default function PatientDashboard() {
  const { profile, user } = usePatient();
  const firstName = (profile?.name ?? user?.username ?? "").split(" ")[0];
  return (
    <>
      <div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900">Hello{firstName ? `, ${firstName}` : ""}</h1>
        <p className="mt-1 text-sm text-slate-500">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <HealthIdentity />
        <LiveQueue />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LatestPrescription />
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
          {QUICK_LINKS.map(({ href, label, note, icon: Icon }) => (
            <Link key={href} href={href} className="group flex items-start gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-purple-200 hover:shadow-md">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-purple-700 group-hover:bg-purple-600 group-hover:text-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-bold text-slate-900">{label}</span>
                <span className="block text-[11px] text-slate-500">{note}</span>
              </span>
            </Link>
          ))}
        </section>
      </div>
    </>
  );
}
