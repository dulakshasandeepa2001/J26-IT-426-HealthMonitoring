"use client";

import { useState } from "react";
import { Clock, Power, X } from "lucide-react";
import { apiRequest } from "@/lib/api";

/** "HH:MM" (24 h) a number of hours from now. */
function hoursFromNow(hours: number) {
  const d = new Date(Date.now() + hours * 3600_000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Doctor's live availability: whether patients can book now, and until when. */
export function AvailabilityControl({ doctorId, doctorName, isLive, availableUntil, onChange }: {
  doctorId: string;
  doctorName: string;
  isLive: boolean;
  availableUntil: string | null;
  onChange: (live: boolean, until: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [until, setUntil] = useState(() => hoursFromNow(2));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(live: boolean, time: string | null) {
    setSaving(true);
    setError("");
    try {
      const data = await apiRequest("/api/doctor/set-availability/", {
        method: "POST",
        body: JSON.stringify({ doctor_id: doctorId, doctor_name: doctorName, is_available: live, available_until: live ? time : null }),
      });
      onChange(Boolean(data?.is_available), data?.available_until ?? null);
      setOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update availability.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="availability-panel"
        className={`group flex w-full items-center gap-3 rounded-2xl border px-4 py-2.5 text-left shadow-sm transition sm:w-auto ${isLive
          ? "border-emerald-300/70 bg-emerald-400/20 hover:bg-emerald-400/30"
          : "border-white/30 bg-white/10 hover:bg-white/20"}`}>
        <span className="relative flex h-3 w-3">
          {isLive && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />}
          <span className={`relative inline-flex h-3 w-3 rounded-full ${isLive ? "bg-emerald-300" : "bg-blue-200"}`} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide">
            {isLive ? "ACCEPTING PATIENTS" : "NOT ACCEPTING"}
            <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase ${isLive ? "bg-emerald-500 text-white" : "bg-white/20 text-blue-50"}`}>{isLive ? "Live" : "Paused"}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-[11px] text-blue-100">
            <Clock className="h-3 w-3" />
            {isLive ? `Available until ${availableUntil ?? "—"} · click to edit` : "Click to go live and accept bookings"}
          </span>
        </span>
        <span className="rounded-xl bg-white/15 p-1.5"><Power className="h-4 w-4" /></span>
      </button>

      {open && (
        <div id="availability-panel" role="dialog" aria-label="Set live availability"
          className="absolute right-0 z-20 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-2xl dark:border-white/10 dark:bg-slate-900 dark:text-white">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Live availability</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-4 w-4" /></button>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Patients can book with you while you are live.</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[1, 2, 4].map((h) => (
              <button key={h} type="button" onClick={() => setUntil(hoursFromNow(h))}
                className="rounded-xl border border-slate-200 py-1.5 text-xs font-semibold hover:border-blue-300 hover:bg-blue-50 dark:border-white/10 dark:hover:bg-white/5">+{h} h</button>
            ))}
          </div>
          <label htmlFor="available-until" className="mt-3 block text-xs font-semibold text-slate-600 dark:text-slate-300">Available until</label>
          <input id="available-until" type="time" value={until} onChange={(e) => setUntil(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5" />
          {error && <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-300">{error}</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" disabled={saving || !until} onClick={() => save(true, until)}
              className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
              {isLive ? "Update time" : "Go live"}
            </button>
            {isLive && (
              <button type="button" disabled={saving} onClick={() => save(false, null)}
                className="flex-1 rounded-xl border border-rose-200 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-400/30 dark:text-rose-300 dark:hover:bg-rose-500/10">
                Stop accepting
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
