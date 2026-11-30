"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays, FileText, LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Pill, Radar, Sparkles, X,
} from "lucide-react";
import { logoutUser } from "@/lib/api";
import { confirmLogout } from "@/components/ui/ConfirmDialog";
import { BrandMark } from "@/components/landing/BrandMark";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { PatientProvider, usePatient } from "./PatientContext";

const navigation = [
  { label: "Dashboard", href: "/patient/dashboard", icon: LayoutDashboard },
  { label: "Appointments", href: "/patient/appointments", icon: CalendarDays },
  { label: "My Prescriptions", href: "/patient/prescriptions", icon: FileText },
  { label: "Medication Schedule", href: "/patient/medications", icon: Pill },
  { label: "Outbreak Radar", href: "/patient/outbreak-radar", icon: Radar },
  { label: "AI Symptom Checker", href: "/patient/symptom-checker", icon: Sparkles },
];
const focusStyle = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2";

function Navigation({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile } = usePatient();

  async function logout() {
    if (!(await confirmLogout())) return;
    try {
      await logoutUser();
      onNavigate?.();
      router.push("/login");
    } catch {
      window.alert("Logout failed. Please try again.");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav aria-label="Patient navigation" className="min-h-0 space-y-1.5 overflow-y-auto px-3 py-5">
        {navigation.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
              title={compact ? item.label : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${focusStyle} ${compact ? "justify-center" : ""} ${active ? "border-purple-200 bg-purple-50 text-purple-700" : "border-transparent text-slate-600 hover:bg-slate-100 hover:text-purple-700"}`}>
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className={compact ? "sr-only" : ""}>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto shrink-0 space-y-2 border-t border-slate-200 p-3">
        {!compact && (
          <div className="px-3 py-2">
            <p className="truncate text-xs font-bold text-slate-800">{profile?.name ?? user?.username ?? " "}</p>
            <p className="mt-1 text-[11px] text-slate-500">{user ? `Patient ID: PAT-${String(user.id).padStart(4, "0")}` : " "}</p>
          </div>
        )}
        <button type="button" onClick={logout} title={compact ? "Log out" : undefined}
          className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 ${focusStyle} ${compact ? "justify-center" : ""}`}>
          <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className={compact ? "sr-only" : ""}>Log out</span>
        </button>
      </div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const { user, profile } = usePatient();
  const name = profile?.name ?? user?.username ?? "";

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div data-legacy-dark className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <header className="sticky top-0 z-30 flex h-20 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 shadow-sm backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" aria-label="Open patient navigation" onClick={() => drawer.current?.showModal()}
            className={`rounded-xl border border-slate-200 p-2.5 text-slate-600 lg:hidden ${focusStyle}`}>
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
          <Link href="/" aria-label="MediTrack home" className={`shrink-0 rounded-2xl ${focusStyle}`}><BrandMark className="h-10 w-10" /></Link>
          <p className="text-xl font-black tracking-tight">MediTrack <span className="ml-1 hidden rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider text-purple-700 sm:inline">Patient Portal</span></p>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          {name && (
            <div className="hidden items-center gap-3 rounded-2xl border border-slate-200 bg-slate-100/80 px-3 py-1.5 md:flex">
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600 text-xs font-bold text-white">{name.charAt(0).toUpperCase()}</span>
              <div><p className="text-xs font-bold">{name}</p><p className="text-[10px] text-slate-500">Patient</p></div>
            </div>
          )}
        </div>
      </header>

      <div className="flex">
        <aside aria-label="Patient sidebar" className={`sticky top-20 z-20 hidden h-[calc(100dvh-5rem)] shrink-0 flex-col border-r border-slate-200 bg-white lg:flex ${compact ? "w-20" : "w-64"}`}>
          <div className={`flex min-h-14 items-center border-b border-slate-100 px-3 ${compact ? "justify-center" : "justify-between"}`}>
            {!compact && <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">My health</span>}
            <button type="button" aria-label={compact ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCompact((value) => !value)}
              className={`rounded-lg p-2 text-slate-500 hover:bg-purple-50 hover:text-purple-700 ${focusStyle}`}>
              {compact ? <PanelLeftOpen aria-hidden="true" className="h-4 w-4" /> : <PanelLeftClose aria-hidden="true" className="h-4 w-4" />}
            </button>
          </div>
          <Navigation compact={compact} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="mx-auto w-full max-w-[1400px] flex-1 space-y-6 p-4 sm:p-6 lg:p-8">{user ? children : null}</main>
          <footer className="mt-auto flex flex-wrap justify-between gap-2 border-t border-slate-200 bg-white px-6 py-3 text-[11px] text-slate-500">
            <span>&copy; {new Date().getFullYear()} MediTrack Patient Portal.</span>
            <span>Emergency: call 1990 (Suwa Seriya).</span>
          </footer>
        </div>
      </div>

      <dialog ref={drawer} aria-label="Patient navigation"
        onClick={(event) => { if (event.target === event.currentTarget) drawer.current?.close(); }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-slate-900/50">
        <div className="flex h-full w-[min(20rem,85vw)] flex-col overflow-y-auto bg-white shadow-2xl">
          <div className="flex h-20 shrink-0 items-center justify-between border-b border-slate-200 px-5">
            <h2 className="text-sm font-bold">Patient navigation</h2>
            <button type="button" aria-label="Close navigation" onClick={() => drawer.current?.close()} className={`rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 ${focusStyle}`}><X aria-hidden="true" className="h-5 w-5" /></button>
          </div>
          <Navigation onNavigate={() => drawer.current?.close()} />
        </div>
      </dialog>
    </div>
  );
}

export default function PatientShell({ children }: { children: ReactNode }) {
  return <PatientProvider><Shell>{children}</Shell></PatientProvider>;
}

/** Page heading used by every patient page. */
export function PatientPageHeader({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      {action}
    </div>
  );
}
