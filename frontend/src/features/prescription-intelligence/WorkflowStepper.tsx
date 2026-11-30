"use client";

import type { ReactNode } from "react";
import { Check, Lock } from "lucide-react";

export type StepStatus = "done" | "active" | "locked";

export interface WorkflowStep {
  id: string;
  label: string;
  hint: string;
  done: boolean;
}

/** Each step unlocks only after every previous step is complete. */
export function stepStatuses(steps: WorkflowStep[]): StepStatus[] {
  let previousDone = true;
  return steps.map((step) => {
    const status: StepStatus = step.done && previousDone ? "done" : previousDone ? "active" : "locked";
    previousDone = previousDone && step.done;
    return status;
  });
}

export function WorkflowStepper({ steps }: { steps: WorkflowStep[] }) {
  const statuses = stepStatuses(steps);
  return (
    <nav aria-label="Prescription workflow" className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
      <ol className="grid gap-2 sm:grid-cols-5">
        {steps.map((step, index) => {
          const status = statuses[index];
          const styles = {
            done: "border-emerald-200 bg-emerald-50 text-emerald-900",
            active: "border-purple-300 bg-purple-50 text-purple-900 ring-2 ring-purple-500/20",
            locked: "border-slate-200 bg-slate-50 text-slate-400",
          }[status];
          return (
            <li key={step.id}>
              <a
                href={`#${step.id}`}
                aria-current={status === "active" ? "step" : undefined}
                className={`flex h-full items-start gap-2.5 rounded-2xl border px-3 py-2.5 text-xs transition-colors ${styles}`}
              >
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                  status === "done" ? "bg-emerald-600 text-white" : status === "active" ? "bg-purple-600 text-white" : "bg-slate-200 text-slate-500"
                }`}>
                  {status === "done" ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : status === "locked" ? <Lock className="h-3 w-3" aria-hidden="true" /> : index + 1}
                </span>
                <span>
                  <span className="block font-bold">Step {index + 1} · {step.label}</span>
                  <span className="mt-0.5 block text-[10px] font-medium opacity-80">
                    {status === "done" ? "Completed" : status === "active" ? step.hint : "Locked until the previous step is done"}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Placeholder shown in place of a step's content while it is locked. */
export function LockedStep({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-500">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <div>
        <p className="font-bold text-slate-600">{title}</p>
        <p className="mt-0.5">{children}</p>
      </div>
    </div>
  );
}
