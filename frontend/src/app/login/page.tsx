"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Lock, ShieldCheck, Sparkles, User } from "lucide-react";
import { apiRequest, getSession } from "@/lib/api";
import { BrandMark } from "@/components/landing/BrandMark";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import authImage from "../../../public/images/hero-clinician.jpg";

function dashboardFor(role: string) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "doctor") return "/doctor/dashboard";
  if (role === "lab") return "/lab/dashboard";
  if (role === "medical_officer" || role === "phi") return "/medical-officer/dashboard";
  return "/patient/dashboard";
}

const inputClass = "w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder-slate-400 shadow-sm transition focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-600/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-400/20";

export default function Login() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
          <div className="w-full max-w-[420px]">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to home
            </Link>

            <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-950 sm:text-[2rem] dark:text-white">Welcome back</h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Sign in to your MediTrack workspace.</p>

            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700 dark:border-blue-400/20 dark:bg-blue-500/10 dark:text-blue-200">
              <ShieldCheck className="h-3.5 w-3.5" /> Doctors · Patients · Laboratory · Medical officers · Admin
            </p>

            {error && (
              <div role="alert" className="mt-6 space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-200">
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

            <form onSubmit={handleLogin} className="mt-7 space-y-5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="username" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Username</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input id="username" type="text" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username" className={inputClass} />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="password" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password}
                    onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" className={`${inputClass} pr-12`} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 transition hover:-translate-y-0.5 hover:bg-blue-700 active:translate-y-0 disabled:translate-y-0 disabled:opacity-60">
                {loading ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" aria-label="Signing in" />
                  : <>Sign in <ArrowRight className="h-4 w-4" /></>}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Don&apos;t have an account?{" "}
              <Link href="/register" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">Create one</Link>
            </p>
          </div>
        </main>
      </div>

      {/* ── Visual side (large screens) ── */}
      <aside className="relative hidden overflow-hidden lg:block lg:w-1/2" aria-hidden="true">
        <Image src={authImage} alt="" fill priority placeholder="blur" sizes="50vw" className="object-cover object-[70%_center]" />
        <div className="absolute inset-0 bg-gradient-to-br from-blue-700/80 via-indigo-800/70 to-slate-950/85" />
        <div className="absolute inset-0 flex flex-col justify-between p-12 text-white">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" /> AI clinical decision support
          </div>
          <div className="max-w-md">
            <h2 className="text-4xl font-bold leading-tight tracking-tight">From conversation to a safe prescription.</h2>
            <p className="mt-4 text-blue-100/90">Consultations analysed, medicines safety-checked before prescribing, and every decision kept with the doctor.</p>
            <div className="mt-8 grid grid-cols-3 gap-3">
              {[["6", "Safety checks"], ["5", "Care roles"], ["1", "Connected flow"]].map(([value, label]) => (
                <div key={label} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="mt-0.5 text-xs text-blue-100/80">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
