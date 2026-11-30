"use client";

import type { ReactNode } from "react";
import { Check, Lock } from "lucide-react";

export type StepStatus = "done" | "active" | "upcoming" | "locked";

export interface WorkflowStep {
  id: string;
  label: string;
  hint: string;
  done: boolean;
}

/** How many steps are complete in order (a later step never counts before an earlier one). */
export function completedCount(steps: WorkflowStep[]): number {
  const index = steps.findIndex((step) => !step.done);
  return index === -1 ? steps.length : index;
}

/**
 * Progress bar for the prescription wizard. The bar fills as steps are completed; a step can be
 * opened again once it is complete or reachable (every earlier step done).
 */
export function WorkflowStepper({ steps, current, onSelect }: {
  steps: WorkflowStep[]; current: number; onSelect: (index: number) => void;
}) {
  const completed = completedCount(steps);
  const percent = Math.round((completed / steps.length) * 100);
  const active = steps[current];
  return (
    <nav aria-label="Prescription steps" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-purple-600">Step {current + 1} of {steps.length}</p>
          <h2 className="mt-0.5 text-lg font-black tracking-tight text-slate-900">{active?.label}</h2>
          <p className="text-xs text-slate-500">{active?.done ? "Completed. Continue to the next step." : active?.hint}</p>
        </div>
        <p className="text-xs font-bold text-slate-600"><span className="text-2xl font-black text-purple-700">{percent}%</span> complete</p>
      </div>

      <div
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={completed}
        aria-label={`${completed} of ${steps.length} steps complete`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-purple-600 via-indigo-500 to-emerald-500 transition-[width] duration-500 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>

      <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((step, index) => {
          const reachable = index <= completed;
          const status: StepStatus = index === current ? "active" : index < completed ? "done" : reachable ? "upcoming" : "locked";
          const styles = {
            done: "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
            active: "border-purple-300 bg-purple-50 text-purple-900 ring-2 ring-purple-500/20",
            upcoming: "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
            locked: "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400",
          }[status];
          const badge = index < completed
            ? "bg-emerald-600 text-white"
            : index === current ? "bg-purple-600 text-white" : "bg-slate-200 text-slate-500";
          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!reachable}
                onClick={() => onSelect(index)}
                aria-current={index === current ? "step" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-xs transition-colors ${styles}`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${badge}`}>
                  {index < completed ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : !reachable ? <Lock className="h-3 w-3" aria-hidden="true" /> : index + 1}
                </span>
                <span className="font-bold">{step.label}</span>
              </button>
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
