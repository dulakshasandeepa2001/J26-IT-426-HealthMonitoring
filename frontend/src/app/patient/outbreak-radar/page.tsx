"use client";

import Link from "next/link";
import { ChevronRight, Info, Radio, ShieldAlert, ShieldCheck, Thermometer } from "lucide-react";
import { PatientPageHeader } from "@/features/patient-portal/PatientShell";

// Moved unchanged from the former single-page patient dashboard (outbreak surveillance module).
export default function OutbreakRadarPage() {
  return (
    <>
      <PatientPageHeader title="Outbreak Radar" description="Disease outbreaks and alert levels near you." />

      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4 max-w-3xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <Radio className="w-4 h-4 animate-pulse text-amber-600" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">Regional Viral Outbreak Radar</h3>
              <p className="text-[11px] text-slate-500">Epidemic surveillance & district threat levels</p>
            </div>
          </div>
          <Link href="/doctor/outbreak-radar" className="text-xs font-bold text-purple-700 hover:text-purple-900 flex items-center gap-0.5">
            <span>Radar Map</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="space-y-2.5">
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5 text-rose-600" />Colombo District</span>
              <span className="text-[10px] font-black uppercase bg-rose-600 text-white px-2 py-0.5 rounded-full">High Spike</span>
            </div>
            <p className="text-xs text-rose-800 leading-snug"><strong>Influenza A & Dengue Serotype 2:</strong> 342 localized cases detected in the past 7 days.</p>
            <span className="text-[10px] text-rose-600 font-semibold block pt-0.5">Safety: Wear masks in crowded clinic rooms and clear rain water containers.</span>
          </div>

          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5"><Thermometer className="w-3.5 h-3.5 text-amber-600" />Gampaha District</span>
              <span className="text-[10px] font-black uppercase bg-amber-500 text-white px-2 py-0.5 rounded-full">Moderate</span>
            </div>
            <p className="text-xs text-amber-800 leading-snug">Seasonal viral pharyngitis cases rising (+18% week-over-week).</p>
          </div>

          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between text-xs">
            <span className="font-bold text-emerald-900 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />Kandy District</span>
            <span className="text-emerald-700 font-semibold text-[11px]">Normal Baseline (Low Risk)</span>
          </div>
        </div>

        <div className="p-3 bg-purple-50 rounded-2xl border border-purple-200 text-xs text-purple-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-purple-600 shrink-0" />
          <span>Your current registered location has active surveillance enabled via H3 spatial density mapping.</span>
        </div>
      </div>
    </>
  );
}
