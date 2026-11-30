"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { AlertTriangle, LogOut, Send, Trash2, XCircle } from "lucide-react";

/**
 * One "Are you sure?" popup for the whole site (logout, delete, remove, reject).
 *
 *   if (!(await confirmAction({ title: "Log out?", confirmLabel: "Log out", kind: "logout" }))) return;
 *
 * <ConfirmHost /> is mounted once in the root layout.
 */
export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  kind?: "delete" | "reject" | "logout" | "warning" | "approve";
}

interface Pending extends ConfirmOptions { resolve: (ok: boolean) => void }

let pending: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  // A second request replaces an open one; the first is treated as cancelled.
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { ...options, resolve };
    emit();
  });
}

function close(ok: boolean) {
  const current = pending;
  pending = null;
  emit();
  current?.resolve(ok);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const ICONS = { delete: Trash2, reject: XCircle, logout: LogOut, warning: AlertTriangle, approve: Send };

// Colour by meaning: red = remove / leave, orange = reject, amber = caution, green = approve / send.
const TONES = {
  delete: { icon: "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400", button: "bg-red-600 hover:bg-red-700 shadow-red-600/20" },
  logout: { icon: "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400", button: "bg-red-600 hover:bg-red-700 shadow-red-600/20" },
  reject: { icon: "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400", button: "bg-orange-600 hover:bg-orange-700 shadow-orange-600/20" },
  warning: { icon: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400", button: "bg-amber-500 hover:bg-amber-600 shadow-amber-500/20" },
  approve: { icon: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400", button: "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20" },
};

export function ConfirmHost() {
  const dialog = useSyncExternalStore(subscribe, () => pending, () => null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dialog) return;
    // Focus "Cancel" first so Enter never confirms by accident; Escape cancels.
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  if (!dialog) return null;
  const kind = dialog.kind ?? "warning";
  const Icon = ICONS[kind];
  const tone = TONES[kind];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 print:hidden" role="presentation">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => close(false)} aria-hidden="true" />
      <div
        role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={dialog.message ? "confirm-message" : undefined}
        className="relative w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <span className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${tone.icon}`}>
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 id="confirm-title" className="mt-4 text-base font-black tracking-tight text-slate-900 dark:text-white">{dialog.title}</h2>
        {dialog.message && <p id="confirm-message" className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{dialog.message}</p>}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button ref={cancelRef} type="button" onClick={() => close(false)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            {dialog.cancelLabel ?? "Cancel"}
          </button>
          <button type="button" onClick={() => close(true)}
            className={`rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-md ${tone.button}`}>
            {dialog.confirmLabel ?? "Yes, continue"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Shared wording for logging out. */
export const confirmLogout = () => confirmAction({
  title: "Log out?",
  message: "You will need to sign in again to continue.",
  confirmLabel: "Log out",
  kind: "logout",
});
