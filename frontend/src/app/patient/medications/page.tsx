"use client";

import { useState } from "react";
import { Check, Pill } from "lucide-react";
import { PatientPageHeader } from "@/features/patient-portal/PatientShell";

// Moved unchanged from the former single-page patient dashboard (medication adherence module).
interface MedicationDose {
  id: string;
  timeSlot: "Morning" | "Afternoon" | "Evening" | "Night";
  timeString: string;
  medicine: string;
  dosage: string;
  mealInstruction: string;
  taken: boolean;
  prescribedBy: string;
}

const INITIAL_DOSES: MedicationDose[] = [
  { id: "med-1", timeSlot: "Morning", timeString: "08:00 AM", medicine: "Metformin 500mg", dosage: "1 Tablet", mealInstruction: "After breakfast", taken: true, prescribedBy: "Dr. Nimal Silva" },
  { id: "med-2", timeSlot: "Morning", timeString: "08:30 AM", medicine: "Paracetamol 500mg", dosage: "2 Tablets", mealInstruction: "After food", taken: true, prescribedBy: "Dr. Priyantha Perera" },
  { id: "med-3", timeSlot: "Afternoon", timeString: "01:30 PM", medicine: "Amoxicillin 250mg", dosage: "1 Capsule", mealInstruction: "After lunch", taken: true, prescribedBy: "Dr. Priyantha Perera" },
  { id: "med-4", timeSlot: "Evening", timeString: "06:30 PM", medicine: "Vitamin C 500mg", dosage: "1 Chewable Tab", mealInstruction: "With water", taken: false, prescribedBy: "Dr. Nimal Silva" },
  { id: "med-5", timeSlot: "Night", timeString: "09:30 PM", medicine: "Montelukast 10mg", dosage: "1 Tablet", mealInstruction: "Before bedtime", taken: false, prescribedBy: "Dr. Anusha Senaratne" },
];

export default function MedicationSchedulePage() {
  const [medications, setMedications] = useState<MedicationDose[]>(INITIAL_DOSES);
  const toggleDose = (id: string) => setMedications((prev) => prev.map((med) => (med.id === id ? { ...med, taken: !med.taken } : med)));
  const completedDoses = medications.filter((m) => m.taken).length;
  const adherenceRate = Math.round((completedDoses / medications.length) * 100);

  return (
    <>
      <PatientPageHeader title="Medication Schedule" description="Track and confirm your daily doses." />

      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-50 text-purple-700 border border-purple-200">
              <Pill className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">Daily Medication Schedule</h3>
              <p className="text-[11px] text-slate-500">Tap a dose when you have taken it</p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs font-black text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full border border-purple-200">{adherenceRate}% Adherence</span>
            <span className="text-[10px] text-slate-400 block mt-0.5">{completedDoses} of {medications.length} Doses Taken</span>
          </div>
        </div>

        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
          <div className="bg-gradient-to-r from-purple-600 to-emerald-500 h-2 rounded-full transition-all duration-500" style={{ width: `${adherenceRate}%` }} />
        </div>

        <div className="space-y-2.5 pt-2">
          {medications.map((med) => (
            <button
              type="button"
              key={med.id}
              onClick={() => toggleDose(med.id)}
              aria-pressed={med.taken}
              className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center justify-between ${
                med.taken ? "bg-emerald-50/60 border-emerald-200/80" : "bg-slate-50/80 hover:bg-slate-100/80 border-slate-200"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className={`w-6 h-6 rounded-xl flex items-center justify-center transition-all ${med.taken ? "bg-emerald-600 text-white shadow-sm" : "border-2 border-slate-300 bg-white"}`}>
                  {med.taken && <Check className="w-4 h-4 stroke-[3]" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold ${med.taken ? "line-through text-slate-400" : "text-slate-900"}`}>{med.medicine}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">{med.dosage}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {med.mealInstruction} &bull; <strong className="text-slate-700">{med.timeSlot} ({med.timeString})</strong>
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${med.taken ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                  {med.taken ? "Completed" : "Due Soon"}
                </span>
                <span className="text-[10px] text-slate-400 block mt-1">{med.prescribedBy}</span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
