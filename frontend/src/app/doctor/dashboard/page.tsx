"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, BookOpen, CalendarClock, CheckCircle2, Clock, FileClock, History, Hourglass, Pill,
  RefreshCw, Stethoscope, UserRound, Users,
} from "lucide-react";
import { apiRequest, getSession } from "@/lib/api";
import { AvailabilityControl } from "@/features/doctor-dashboard/AvailabilityControl";

// /api/doctor/queue/ (accounts.views.get_doctor_queue) and /get-tasks/ (taskcreate.views.get_tasks).
interface QueueItem {
  id: number;
  token_label: string;
  patient_name: string;
  patient_age: number | null;
  status: string;
  reason: string;
  created_at: string | null;
}
interface QueueStats { total: number; waiting: number; serving: number; completed: number; now_serving_token: string | null }
interface DoctorTask {
  task_id: number;
  task_title: string;
  task_type: string;
  start_time: string;
  end_time: string;
  priority: string;
  is_completed: boolean;
}
interface Overview {
  doctorId: string;
  doctorName: string;
  greeting: string;
  dateLabel: string;
  isLive: boolean;
  availableUntil: string | null;
  stats: QueueStats;
  queue: QueueItem[];
  tasks: DoctorTask[];
}
type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: Overview };

const STATUS = {
  booked: { label: "Waiting", style: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200" },
  serving: { label: "In consultation", style: "bg-blue-100 text-blue-800 dark:bg-blue-400/15 dark:text-blue-200" },
  completed: { label: "Done", style: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200" },
  cancelled: { label: "Cancelled", style: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300" },
} as const;

const card = "rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900/70";

function localDate(now: Date) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split("T")[0];
}
function greetingFor(hour: number) {
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}
const time = (value: string) => value?.slice(0, 5) ?? "";

async function loadOverview(): Promise<Overview> {
  const { user } = await getSession();
  if (!user || user.role !== "doctor" || !user.doctorID) throw new Error("Sign in with an approved doctor account to see your dashboard.");
  const now = new Date();
  const date = localDate(now);
  const id = encodeURIComponent(user.doctorID);
  const [queueData, taskData] = await Promise.all([
    apiRequest(`/api/doctor/queue/?doctor_id=${id}&date=${date}`),
    apiRequest(`/get-tasks/?doctor_id=${id}&task_date=${date}`).catch(() => ({ tasks: [] })),
  ]);
  const raw = user.username.replace(/^dr[._\s]*/i, "");
  return {
    doctorId: user.doctorID,
    doctorName: `Dr. ${raw.charAt(0).toUpperCase()}${raw.slice(1)}`,
    greeting: greetingFor(now.getHours()),
    dateLabel: now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    isLive: Boolean(queueData?.is_live),
    availableUntil: queueData?.available_until ?? null,
    stats: queueData?.stats ?? { total: 0, waiting: 0, serving: 0, completed: 0, now_serving_token: null },
    queue: Array.isArray(queueData?.queue) ? queueData.queue : [],
    tasks: Array.isArray(taskData?.tasks) ? taskData.tasks : [],
  };
}

function StatCard({ icon: Icon, label, value, hint, tint }: {
  icon: typeof Users; label: string; value: string | number; hint: string; tint: string;
}) {
  return (
    <div className={`${card} p-5`}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tint}`}><Icon className="h-4.5 w-4.5" /></span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">{value}</p>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  );
}

export default function DoctorDashboard() {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  const refresh = useCallback(() => {
    loadOverview()
      .then((data) => setState({ status: "ready", data }))
      .catch((err: unknown) => setState({ status: "error", message: err instanceof Error ? err.message : "Could not load the dashboard." }));
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const data = state.status === "ready" ? state.data : null;
  const upNext = data?.queue.filter((item) => item.status === "booked" || item.status === "serving") ?? [];

  return (
    <main data-theme-native className="min-w-0 flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
      {/* ── Welcome banner ── */}
      {/* No overflow-hidden here: the availability panel opens outside the banner. */}
      <section className="relative z-10 rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-indigo-800 p-6 text-white shadow-xl shadow-blue-600/20 sm:p-8">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden="true">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-sky-300/30 blur-3xl" />
        </div>
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm text-blue-100">{data?.dateLabel ?? " "}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {data ? `${data.greeting}, ${data.doctorName}` : "Doctor dashboard"}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-blue-100">
              {data
                ? data.stats.waiting > 0
                  ? `${data.stats.waiting} patient${data.stats.waiting === 1 ? " is" : "s are"} waiting in today's queue.`
                  : "No patients are waiting right now."
                : "Loading today's overview…"}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {data && (
              <AvailabilityControl doctorId={data.doctorId} doctorName={data.doctorName} isLive={data.isLive} availableUntil={data.availableUntil}
                onChange={(isLive, availableUntil) => setState({ status: "ready", data: { ...data, isLive, availableUntil } })} />
            )}
            <Link href="/doctor/consultation-room" className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-blue-700 shadow-lg transition hover:bg-blue-50">
              <Stethoscope className="h-4 w-4" /> Open Consultation Room <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </section>

      {state.status === "error" && (
        <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-200">{state.message}</p>
      )}

      {/* ── Today's numbers ── */}
      <section aria-label="Today's numbers" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Users} label="Patients today" value={data?.stats.total ?? "–"} hint="Booked for today"
          tint="bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300" />
        <StatCard icon={Hourglass} label="Waiting" value={data?.stats.waiting ?? "–"} hint="In the queue now"
          tint="bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300" />
        <StatCard icon={UserRound} label="Now serving" value={data?.stats.now_serving_token ?? "–"} hint={data?.stats.serving ? "In consultation" : "Next in line"}
          tint="bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300" />
        <StatCard icon={CheckCircle2} label="Completed" value={data?.stats.completed ?? "–"} hint="Consultations finished"
          tint="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300" />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ── Up next ── */}
        <section className={`${card} min-w-0 p-5 sm:p-6 lg:col-span-2`} aria-labelledby="up-next-title">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="up-next-title" className="text-base font-semibold text-slate-950 dark:text-white">Up next</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s appointment queue</p>
            </div>
            <button type="button" onClick={() => { setState({ status: "loading" }); refresh(); }} disabled={state.status === "loading"}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5">
              <RefreshCw className={`h-3.5 w-3.5 ${state.status === "loading" ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>

          <ul className="mt-5 divide-y divide-slate-100 dark:divide-white/5">
            {state.status === "loading" && [0, 1, 2].map((i) => (
              <li key={i} className="flex items-center gap-4 py-3"><span className="h-10 w-14 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" /><span className="h-4 flex-1 animate-pulse rounded bg-slate-100 dark:bg-white/5" /></li>
            ))}
            {data && upNext.length === 0 && (
              <li className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No patients waiting. New bookings will appear here.</li>
            )}
            {upNext.slice(0, 6).map((item) => {
              const status = STATUS[item.status as keyof typeof STATUS] ?? STATUS.booked;
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <span className="flex h-10 min-w-14 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 px-2 text-sm font-bold text-white">{item.token_label}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.patient_name}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.patient_age != null ? `${item.patient_age} yrs` : "Age not recorded"} · {item.reason}
                    </p>
                  </div>
                  {item.created_at && <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400"><Clock className="h-3.5 w-3.5" />{item.created_at}</span>}
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.style}`}>{status.label}</span>
                </li>
              );
            })}
          </ul>
          {data && data.queue.length > 0 && (
            <Link href="/doctor/consultation-room" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400">
              See the full queue in the Consultation Room <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </section>

        {/* ── Today's schedule ── */}
        <section className={`${card} min-w-0 p-5 sm:p-6`} aria-labelledby="schedule-title">
          <h2 id="schedule-title" className="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-white">
            <CalendarClock className="h-4.5 w-4.5 text-indigo-500" /> Today&apos;s schedule
          </h2>
          <ul className="mt-4 space-y-3">
            {state.status === "loading" && <li className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/5" />}
            {data && data.tasks.length === 0 && (
              <li className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                Nothing scheduled today.
                <Link href="/doctor/consultation-room" className="mt-1 block font-semibold text-blue-600 dark:text-blue-400">Add a task</Link>
              </li>
            )}
            {data?.tasks.map((task) => (
              <li key={task.task_id} className="rounded-2xl border border-slate-200 p-3.5 dark:border-white/10">
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-sm font-semibold ${task.is_completed ? "text-slate-400 line-through" : "text-slate-900 dark:text-white"}`}>{task.task_title}</p>
                  {task.priority === "high" && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700 dark:bg-rose-500/15 dark:text-rose-200">High</span>}
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" /> {time(task.start_time)} – {time(task.end_time)} · <span className="capitalize">{task.task_type}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* ── Quick access ── */}
      <section aria-labelledby="quick-access-title">
        <h2 id="quick-access-title" className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">Quick access</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { href: "/doctor/consultation-room", icon: Stethoscope, title: "Consultation Room", text: "Queue, patient and voice analysis" },
            { href: "/doctor/prescription-workspace", icon: Pill, title: "Prescription Workspace", text: "Safety-screened prescribing" },
            { href: "/doctor/prescription-records", icon: FileClock, title: "Prescription Records", text: "Past prescriptions" },
            { href: "/doctor/patient-medication-history", icon: History, title: "Medication History", text: "A patient's medicines" },
            { href: "/doctor/medicine-knowledge", icon: BookOpen, title: "Medicine Knowledge", text: "Formulary and rules" },
          ].map(({ href, icon: Icon, title, text }) => (
            <Link key={href} href={href} className={`${card} group flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md dark:hover:border-blue-400/30`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{title}</span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{text}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
