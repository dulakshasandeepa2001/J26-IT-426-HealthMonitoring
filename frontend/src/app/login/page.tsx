"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle, ArrowBigUp, ArrowLeft, ArrowRight, Eye, EyeOff, FlaskConical, HeartPulse, Lock, LogIn, Radar, ShieldCheck,
  Stethoscope, User, UserCog, UserPlus,
} from "lucide-react";
import { apiRequest, getSession } from "@/lib/api";
import { BrandMark } from "@/components/landing/BrandMark";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { AuthScene, AuthSceneBanner } from "@/components/landing/AuthScene";
import authImage from "../../../public/images/doctor-checkup.jpg";

function dashboardFor(role: string) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "doctor") return "/doctor/dashboard";
  if (role === "lab") return "/lab/dashboard";
  if (role === "medical_officer" || role === "phi") return "/medical-officer/dashboard";
  return "/patient/dashboard";
}

const inputClass = "w-full rounded-2xl border border-slate-200 bg-white py-4 pl-[3.6rem] pr-4 text-sm font-medium text-slate-900 placeholder-slate-400 shadow-sm transition hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-600/15 dark:border-white/10 dark:bg-slate-950/40 dark:text-white dark:placeholder-slate-500 dark:hover:border-white/20 dark:focus:border-blue-400 dark:focus:ring-blue-400/20";

const ROLES = [
  { icon: Stethoscope, label: "Doctor" },
  { icon: HeartPulse, label: "Patient" },
  { icon: FlaskConical, label: "Lab" },
  { icon: Radar, label: "Officer" },
  { icon: UserCog, label: "Admin" },
];

export default function Login() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Already signed in: go straight to the right dashboard.
  useEffect(() => {
    let active = true;
    getSession().then(({ user }) => {
      if (!active) return;
      if (!user) {
        localStorage.removeItem("meditrack_user");
        return;
      }
      localStorage.setItem("meditrack_user", JSON.stringify(user));
      router.replace(dashboardFor(user.role));
    }).catch(() => { /* Keep login available if the backend is temporarily offline. */ });
    return () => { active = false; };
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!username || !password) {
      setError("Please enter your username and password.");
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest("/login/", { method: "POST", body: JSON.stringify({ username, password }) });
      localStorage.setItem("meditrack_user", JSON.stringify({
        id: data.id,
        username: data.username,
        role: data.role,
        doctorID: data.doctorID,
        lab_name: data.lab_name,
        license_id: data.license_id,
        lab_address: data.lab_address,
        officer_id: data.officer_id || data.doctorID || data.license_id,
        assigned_area: data.assigned_area,
        moh_office: data.moh_office,
        designation: data.designation,
      }));
      window.location.href = dashboardFor(data.role);
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : "Invalid username or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-theme-native className="flex min-h-screen bg-white font-sans text-slate-900 selection:bg-blue-600 selection:text-white dark:bg-slate-950 dark:text-slate-100">
      {/* ── Form side ── */}
      <div className="relative flex w-full flex-col lg:w-1/2">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -left-32 top-10 h-80 w-80 rounded-full bg-blue-200/40 blur-[120px] dark:bg-blue-600/20" />
          <div className="absolute -bottom-20 right-0 h-72 w-72 rounded-full bg-indigo-200/40 blur-[120px] dark:bg-indigo-600/20" />
        </div>

        <header className="relative flex items-center justify-between px-5 py-5 sm:px-10">
          <Link href="/" className="flex items-center gap-2.5" aria-label="MediTrack home">
            <BrandMark className="h-9 w-9" />
            <span className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">MediTrack</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="relative flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-10">
          <div className="cine-reveal w-full max-w-[440px]">
            <AuthSceneBanner image={authImage} position="object-[30%_25%]" caption="Care starts with listening." />
            <Link href="/" className="group inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" /> Back to home
            </Link>

            {/* Card */}
            <div className="relative mt-5 rounded-[2rem] border border-slate-200/80 bg-white/85 p-6 shadow-2xl shadow-blue-950/10 backdrop-blur-xl sm:p-8 dark:border-white/10 dark:bg-slate-900/70 dark:shadow-black/40">
              {/* Glow line along the top edge */}
              <div className="absolute inset-x-10 -top-px h-px bg-gradient-to-r from-transparent via-blue-500 to-transparent" aria-hidden="true" />

              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-[1.9rem] font-bold leading-tight tracking-tight text-slate-950 sm:text-[2.15rem] dark:text-white">Welcome back</h1>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Sign in to continue to your workspace.</p>
                </div>
                <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30" aria-hidden="true">
                  <LogIn className="h-5 w-5" />
                  <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400 dark:border-slate-900" />
                  </span>
                </span>
              </div>

              {/* One sign-in, every role */}
              <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/80 p-3 dark:border-white/5 dark:bg-white/[0.03]">
                <ul className="grid grid-cols-5 gap-1.5">
                  {ROLES.map(({ icon: Icon, label }) => (
                    <li key={label} title={label} className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-slate-200/80 dark:bg-white/5 dark:text-blue-300 dark:ring-white/10">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-[10px] font-semibold leading-tight text-slate-600 dark:text-slate-400">{label}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 border-t border-slate-200/70 pt-2.5 text-center text-[11px] text-slate-500 dark:border-white/5 dark:text-slate-400">
                  One sign-in for every role. Your own dashboard opens automatically.
                </p>
              </div>

              {error && (
                <div key={error} role="alert" className="cine-shake mt-5 space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-200">
                  <p className="flex items-start gap-2.5"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span className="font-semibold">{error}</span></p>
                  {error.toLowerCase().includes("slmc") && (
                    <p className="flex items-center justify-between gap-2 border-t border-rose-200/80 pt-2 text-[11px] dark:border-rose-400/20">
                      <span>Need to check your SLMC status?</span>
                      <a href="https://medicalcouncil.lk/renewal/verify/registration" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold underline">
                        SLMC verify portal <ArrowRight className="h-3 w-3" />
                      </a>
                    </p>
                  )}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="username" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Username</label>
                  <div className="group relative">
                    <span className="pointer-events-none absolute left-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-slate-100 text-slate-400 transition group-focus-within:bg-blue-50 group-focus-within:text-blue-600 dark:bg-white/5 dark:group-focus-within:bg-blue-500/15 dark:group-focus-within:text-blue-300">
                      <User className="h-4 w-4" />
                    </span>
                    <input id="username" type="text" autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username" className={inputClass} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
                  <div className="group relative">
                    <span className="pointer-events-none absolute left-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-slate-100 text-slate-400 transition group-focus-within:bg-blue-50 group-focus-within:text-blue-600 dark:bg-white/5 dark:group-focus-within:bg-blue-500/15 dark:group-focus-within:text-blue-300">
                      <Lock className="h-4 w-4" />
                    </span>
                    <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                      onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                      onBlur={() => setCapsLock(false)}
                      placeholder="Enter your password" className={`${inputClass} pr-14`} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {capsLock && (
                    <p className="flex items-center gap-1.5 pl-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                      <ArrowBigUp className="h-3.5 w-3.5" /> Caps Lock is on
                    </p>
                  )}
                </div>

                <button type="submit" disabled={loading}
                  className="btn-shine mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 py-4 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-blue-600/45 active:translate-y-0 disabled:translate-y-0 disabled:opacity-70">
                  {loading
                    ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" /> Signing in…</>
                    : <>Sign in <ArrowRight className="h-4 w-4" /></>}
                </button>
              </form>

              <div className="my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500" aria-hidden="true">
                <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /> New to MediTrack? <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
              </div>

              <Link href="/register"
                className="group flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3.5 text-sm font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-blue-200 hover:text-blue-700 hover:shadow-lg hover:shadow-blue-900/5 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:border-blue-400/30">
                <UserPlus className="h-4 w-4" /> Create an account
              </Link>
            </div>

            <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400 dark:text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Protected sign-in. Every prescription is still approved by a doctor.
            </p>
          </div>
        </main>
      </div>

      {/* ── Visual side (large screens) ── */}
      <AuthScene
        image={authImage}
        position="object-[30%_center]"
        eyebrow="Welcome back"
        title={<>Care starts with listening.<br /><span className="cine-shine">Safety follows every step.</span></>}        text="Pick up where you left off: your live queue, consultations, and prescriptions waiting for your approval."
        chips={[
          { icon: HeartPulse, label: "Vitals recorded", value: "BP 120/80" },
          { icon: ShieldCheck, label: "Allergy check", value: "No match" },
        ]}
        stats={[["6", "Safety checks"], ["5", "Care roles"], ["1", "Connected flow"]]}
      />
    </div>
  );
}
