"use client";

import { useState, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiRequest } from "@/lib/api";
import {
  AlertCircle, ArrowLeft, ArrowRight, Building2, Calendar, Check, CheckCircle2, ExternalLink, Eye, EyeOff,
  FlaskConical, GraduationCap, HeartPulse, Landmark, Loader2, Lock, LogIn, Mail, MapPin, Phone, Pill, Radar,
  ShieldCheck, Stethoscope, User, UserPlus, type LucideIcon,
} from "lucide-react";
import { BrandMark } from "@/components/landing/BrandMark";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { AuthScene, AuthSceneBanner } from "@/components/landing/AuthScene";
import registerImage from "../../../public/images/pharmacist.jpg";

type Role = "patient" | "doctor" | "lab" | "medical_officer";

const ROLE_OPTIONS: { value: Role; label: string; hint: string; icon: LucideIcon }[] = [
  { value: "patient", label: "Patient", hint: "Book visits, get prescriptions", icon: HeartPulse },
  { value: "doctor", label: "Doctor", hint: "SLMC verified prescribing", icon: Stethoscope },
  { value: "lab", label: "Laboratory", hint: "Upload and share results", icon: FlaskConical },
  { value: "medical_officer", label: "Medical officer", hint: "MOH / PHI area insights", icon: Radar },
];

const AREAS = [
  "Colombo North", "Colombo South", "Colombo East", "Gampaha", "Negombo", "Kalutara", "Kandy", "Matale",
  "Galle", "Matara", "Kurunegala", "Jaffna", "Ratnapura", "Kegalle", "Anuradhapura", "Badulla",
];

const inputClass = "w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-[3.4rem] pr-4 text-sm font-medium text-slate-900 placeholder-slate-400 shadow-sm transition hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-600/15 dark:border-white/10 dark:bg-slate-950/40 dark:text-white dark:placeholder-slate-500 dark:[color-scheme:dark] dark:hover:border-white/20 dark:focus:border-blue-400 dark:focus:ring-blue-400/20";
const plainInputClass = "w-full rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-medium text-slate-900 placeholder-slate-400 shadow-sm transition hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-600/15 dark:border-white/10 dark:bg-slate-950/40 dark:text-white dark:placeholder-slate-500 dark:[color-scheme:dark] dark:focus:border-blue-400 dark:focus:ring-blue-400/20";
const labelClass = "text-xs font-semibold text-slate-700 dark:text-slate-300";

/** Labelled input with the icon in a tinted tile that lights up on focus (same style as sign in). */
function Field({ id, label, icon: Icon, required, children }: {
  id?: string; label: string; icon: LucideIcon; required?: boolean; children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={labelClass}>{label}{required && <span className="text-rose-500"> *</span>}</label>
      <div className="group relative">
        <span className="pointer-events-none absolute left-1.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-slate-100 text-slate-400 transition group-focus-within:bg-blue-50 group-focus-within:text-blue-600 dark:bg-white/5 dark:group-focus-within:bg-blue-500/15 dark:group-focus-within:text-blue-300">
          <Icon className="h-4 w-4" />
        </span>
        {children}
      </div>
    </div>
  );
}

function StepHeading({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-bold text-white shadow-md shadow-blue-600/25">{step}</span>
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
        {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

export default function Register() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [birthday, setBirthday] = useState("");
  const [role, setRole] = useState<Role>("patient");
  const [gender, setGender] = useState<"" | "female" | "male">("");
  const [nicNumber, setNicNumber] = useState("");
  const [degrees, setDegrees] = useState("");
  const [universityList, setUniversityList] = useState<string[]>([]);
  const [selectedUniversity, setSelectedUniversity] = useState("");
  const [otherUniversity, setOtherUniversity] = useState("");
  const [workingHospital, setWorkingHospital] = useState("");
  const [slmcRegNo, setSlmcRegNo] = useState("");
  const [slmcVerified, setSlmcVerified] = useState<boolean | null>(null);
  const [slmcChecking, setSlmcChecking] = useState(false);
  const [slmcFeedback, setSlmcFeedback] = useState("");
  const [labName, setLabName] = useState("");
  const [labAddress, setLabAddress] = useState("");
  const [licenseId, setLicenseId] = useState("");
  const [officerId, setOfficerId] = useState("");
  const [assignedArea, setAssignedArea] = useState("Colombo North");
  const [mohOffice, setMohOffice] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadUniversities = async () => {
      try {
        const response = await fetch(
          "http://universities.hipolabs.com/search?country=Sri Lanka"
        );
        const data = await response.json();
        const universityNames = data.map((item: { name: string }) => item.name);
        setUniversityList(universityNames);
      } catch (error) {
        console.error("Failed to load universities:", error);
      }
    };
    loadUniversities();
  }, []);

  const handleVerifySlmc = async () => {
    if (!slmcRegNo.trim()) {
      setSlmcFeedback("Please enter your SLMC Registration Number first.");
      setSlmcVerified(false);
      return;
    }
    setSlmcChecking(true);
    setSlmcFeedback("");
    try {
      const res = await apiRequest("/api/doctor/verify-slmc/", {
        method: "POST",
        body: JSON.stringify({
          slmc_reg_no: slmcRegNo.trim(),
          nic: nicNumber.trim(),
          name: username.trim(),
        }),
      });
      if (res && res.verified) {
        setSlmcVerified(true);
        setSlmcFeedback(res.message || `Verified: ${res.slmc_reg_no}`);
      } else {
        setSlmcVerified(false);
        setSlmcFeedback(res.message || "Registration number could not be verified on medicalcouncil.lk");
      }
    } catch (err: unknown) {
      setSlmcVerified(false);
      setSlmcFeedback(err instanceof Error ? err.message : "SLMC verification check failed.");
    } finally {
      setSlmcChecking(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    if (!username || !email || !password || !phone || !birthday || !role || !nicNumber) {
      setError("Please fill in all required fields.");
      setLoading(false);
      return;
    }

    if (role === "patient" && !gender) {
      setError("Please select your gender.");
      setLoading(false);
      return;
    }

    if (role === "doctor" && !slmcRegNo.trim()) {
      setError("Please enter your Sri Lanka Medical Council (SLMC) Registration Number.");
      setLoading(false);
      return;
    }

    if (role === "lab" && (!labName || !labAddress || !licenseId)) {
      setError("Please fill in all laboratory details.");
      setLoading(false);
      return;
    }

    if (role === "medical_officer" && (!officerId || !assignedArea)) {
      setError("Please fill in Officer Registration ID and Assigned Health Area.");
      setLoading(false);
      return;
    }

    try {
      const now = new Date().toISOString();
      const uniToSubmit = selectedUniversity === "other" ? otherUniversity : selectedUniversity;

      const res = await apiRequest("/create-user/", {
        method: "POST",
        body: JSON.stringify({
          username,
          email,
          password,
          phone,
          birthday,
          role,
          ...(role === "patient" ? { gender } : {}),
          NIC_number: nicNumber,
          degrees,
          university: uniToSubmit,
          working_hospital: workingHospital,
          slmc_reg_no: slmcRegNo.trim(),
          lab_name: labName,
          lab_address: labAddress,
          license_id: licenseId,
          officer_id: officerId,
          assigned_area: assignedArea,
          moh_office: mohOffice || `MOH Office - ${assignedArea}`,
          created_at: now,
          updated_at: now,
        }),
      });

      if (role === "doctor") {
        setSuccess(res.message || "SLMC Verified! Doctor account created successfully! Redirecting to login...");
      } else if (role === "lab") {
        setSuccess("Laboratory registered successfully! Redirecting to login...");
      } else if (role === "medical_officer") {
        setSuccess("Medical Officer / PHI registered successfully! Redirecting to login...");
      } else {
        setSuccess("Account created successfully! Redirecting to login...");
      }
      setTimeout(() => {
        router.push("/login");
      }, 2000);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message || "Failed to create account. Please check user details.");
      } else {
        setError("Failed to create account. Please check user details.");
      }
    } finally {
      setLoading(false);
    }
  };

  const extraStepTitle = role === "doctor" ? "Professional details" : role === "lab" ? "Laboratory details" : "Officer details";

  return (
    <div data-theme-native className="flex h-[100dvh] overflow-clip bg-white font-sans text-slate-900 selection:bg-blue-600 selection:text-white dark:bg-slate-950 dark:text-slate-100">
      {/* ── Form side ── */}
      <div className="relative flex min-h-0 w-full flex-col lg:w-1/2">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -left-32 top-10 h-80 w-80 rounded-full bg-blue-200/40 blur-[120px] dark:bg-blue-600/20" />
          <div className="absolute bottom-40 right-0 h-72 w-72 rounded-full bg-indigo-200/40 blur-[120px] dark:bg-indigo-600/20" />
        </div>

        <header className="relative flex items-center justify-between px-5 py-5 sm:px-10">
          <Link href="/" className="flex items-center gap-2.5" aria-label="MediTrack home">
            <BrandMark className="h-9 w-9" />
            <span className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">MediTrack</span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="relative flex min-h-0 flex-1 items-center justify-center px-5 pb-5 pt-1 sm:px-10">
          <div className="cine-reveal flex max-h-full w-full max-w-[560px] flex-col">
            <AuthSceneBanner image={registerImage} position="object-[50%_30%]" caption="Join the network that checks every medicine." />

            <Link href="/" className="group inline-flex w-fit shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" /> Back to home
            </Link>

            {/* Card */}
            <div className="relative mt-4 flex min-h-0 flex-col overflow-clip rounded-[2rem] border border-slate-200/80 bg-white/85 shadow-2xl shadow-blue-950/10 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/70 dark:shadow-black/40">
              <div className="absolute inset-x-10 top-0 z-10 h-px bg-gradient-to-r from-transparent via-blue-500 to-transparent" aria-hidden="true" />
              <div className="card-scroll min-h-0 overflow-y-auto overscroll-contain p-6 sm:p-8">

              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-[1.9rem] font-bold leading-tight tracking-tight text-slate-950 sm:text-[2.15rem] dark:text-white">Create your account</h1>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">It takes about a minute. Pick your role to begin.</p>
                </div>
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30" aria-hidden="true">
                  <UserPlus className="h-5 w-5" />
                </span>
              </div>

              {error && (
                <div key={error} role="alert" className="cine-shake mt-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
                </div>
              )}

              {success && (
                <div role="status" className="mt-6 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /><span>{success}</span>
                </div>
              )}

              <form onSubmit={handleRegister} className="mt-7 space-y-7" noValidate>
                {/* Step 1: role */}
                <fieldset className="space-y-3.5">
                  <legend className="sr-only">Account type</legend>
                  <StepHeading step={1} title="I am joining as" />
                  <div className="grid grid-cols-2 gap-2.5">
                    {ROLE_OPTIONS.map(({ value, label, hint, icon: Icon }) => {
                      const active = role === value;
                      return (
                        <label key={value}
                          className={`relative flex cursor-pointer items-center gap-3 rounded-2xl border p-3 transition ${
                            active
                              ? "border-blue-500 bg-blue-50/80 shadow-md shadow-blue-600/10 ring-4 ring-blue-600/10 dark:border-blue-400/60 dark:bg-blue-500/10 dark:ring-blue-400/10"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]"
                          }`}>
                          <input type="radio" name="role" value={value} checked={active} onChange={() => setRole(value)} className="sr-only" />
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                            active ? "bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30" : "bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-300"}`}>
                            <Icon className="h-4.5 w-4.5" />
                          </span>
                          <span className="min-w-0">
                            <span className={`block text-sm font-semibold ${active ? "text-blue-700 dark:text-blue-200" : "text-slate-800 dark:text-slate-100"}`}>{label}</span>
                            <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">{hint}</span>
                          </span>
                          {active && (
                            <span className="absolute right-2.5 top-2.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-blue-600 text-white">
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Step 2: personal details */}
                <div className="space-y-4">
                  <StepHeading step={2} title="Your details" hint="Used to sign in and to identify you on records." />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field id="username" label="Username" icon={User} required>
                      <input id="username" type="text" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. johndoe" className={inputClass} />
                    </Field>
                    <Field id="email" label="Email address" icon={Mail} required>
                      <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                        placeholder="john@example.com" className={inputClass} />
                    </Field>
                    <Field id="password" label="Password" icon={Lock} required>
                      <input id="password" type={showPassword ? "text" : "password"} autoComplete="new-password" value={password}
                        onChange={(e) => setPassword(e.target.value)} placeholder="Create a password" className={`${inputClass} pr-12`} />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white">
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </Field>
                    <Field id="phone" label="Phone number" icon={Phone} required>
                      <input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
                        placeholder="0771234567" className={inputClass} />
                    </Field>
                    <Field id="birthday" label="Date of birth" icon={Calendar} required>
                      <input id="birthday" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} className={inputClass} />
                    </Field>
                    <Field id="nic" label="NIC number" icon={Landmark} required>
                      <input id="nic" type="text" value={nicNumber} onChange={(e) => setNicNumber(e.target.value)}
                        placeholder="199912345678" className={inputClass} />
                    </Field>
                  </div>

                  {/* Patient gender: used for pregnancy / breastfeeding medicine checks */}
                  {role === "patient" && (
                    <fieldset className="space-y-1.5">
                      <legend className={labelClass}>Gender<span className="text-rose-500"> *</span></legend>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(["female", "male"] as const).map((value) => {
                          const active = gender === value;
                          return (
                            <label key={value}
                              className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                                active
                                  ? "border-blue-500 bg-blue-50 text-blue-700 ring-4 ring-blue-600/10 dark:border-blue-400/60 dark:bg-blue-500/10 dark:text-blue-200"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                              }`}>
                              <input type="radio" name="gender" value={value} checked={active} onChange={() => setGender(value)} className="sr-only" />
                              {active && <Check className="h-4 w-4" strokeWidth={3} />}
                              {value === "female" ? "Female" : "Male"}
                            </label>
                          );
                        })}
                      </div>
                      <p className="pl-1 text-[11px] text-slate-500 dark:text-slate-400">Used only for medicine safety checks, such as pregnancy.</p>
                    </fieldset>
                  )}
                </div>

                {/* Step 3: role-specific details */}
                {role !== "patient" && (
                  <div key={role} className="cine-reveal space-y-4 rounded-3xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-white/10 dark:bg-white/[0.03]">
                    <StepHeading step={3} title={extraStepTitle}
                      hint={role === "doctor" ? "Verified with the Sri Lanka Medical Council before you can sign in."
                        : role === "lab" ? "Shown to doctors and patients on lab results."
                        : "Sets the area you see on the outbreak dashboard."} />

                    {role === "doctor" && (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label htmlFor="slmc" className={labelClass}>SLMC registration number<span className="text-rose-500"> *</span></label>
                            <a href="https://medicalcouncil.lk/renewal/verify/registration" target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 dark:text-blue-300">
                              SLMC portal <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          <div className="flex gap-2">
                            <div className="group relative flex-1">
                              <span className="pointer-events-none absolute left-1.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-slate-100 text-slate-400 transition group-focus-within:bg-blue-50 group-focus-within:text-blue-600 dark:bg-white/5 dark:group-focus-within:text-blue-300">
                                <ShieldCheck className="h-4 w-4" />
                              </span>
                              <input id="slmc" type="text" value={slmcRegNo}
                                onChange={(e) => { setSlmcRegNo(e.target.value); setSlmcVerified(null); setSlmcFeedback(""); }}
                                placeholder="e.g. 24501"
                                className={`${inputClass} ${slmcVerified === true ? "border-emerald-500! focus:ring-emerald-500/15!" : slmcVerified === false ? "border-rose-400! focus:ring-rose-500/15!" : ""}`} />
                            </div>
                            <button type="button" disabled={slmcChecking || !slmcRegNo.trim()} onClick={handleVerifySlmc}
                              className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-blue-600 px-4 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-white/10 dark:disabled:text-slate-500">
                              {slmcChecking ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking…</> : "Verify"}
                            </button>
                          </div>
                          {slmcFeedback && (
                            <p className={`flex items-start gap-1.5 rounded-xl border p-2.5 text-[11px] font-medium ${
                              slmcVerified === true
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200"
                                : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-200"}`}>
                              {slmcVerified === true ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                              <span>{slmcFeedback}</span>
                            </p>
                          )}
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field id="degrees" label="Degrees" icon={GraduationCap}>
                            <input id="degrees" type="text" value={degrees} onChange={(e) => setDegrees(e.target.value)} placeholder="e.g. MBBS, MD" className={inputClass} />
                          </Field>
                          <Field id="hospital" label="Working hospital" icon={Building2}>
                            <input id="hospital" type="text" value={workingHospital} onChange={(e) => setWorkingHospital(e.target.value)} placeholder="e.g. General Hospital" className={inputClass} />
                          </Field>
                        </div>
                        <div className="space-y-1.5">
                          <label htmlFor="university" className={labelClass}>University</label>
                          <select id="university" value={selectedUniversity} onChange={(e) => setSelectedUniversity(e.target.value)} className={plainInputClass}>
                            <option value="">Select university</option>
                            {universityList.map((uni) => <option key={uni} value={uni}>{uni}</option>)}
                            <option value="other">Other university</option>
                          </select>
                        </div>
                        {selectedUniversity === "other" && (
                          <div className="space-y-1.5">
                            <label htmlFor="otherUniversity" className={labelClass}>University name</label>
                            <input id="otherUniversity" type="text" value={otherUniversity} onChange={(e) => setOtherUniversity(e.target.value)}
                              placeholder="Enter university name" className={plainInputClass} />
                          </div>
                        )}
                      </>
                    )}

                    {role === "lab" && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field id="labName" label="Laboratory name" icon={Building2} required>
                            <input id="labName" type="text" value={labName} onChange={(e) => setLabName(e.target.value)} placeholder="e.g. Asiri Central Lab" className={inputClass} />
                          </Field>
                          <Field id="licenseId" label="Licence / registration ID" icon={ShieldCheck} required>
                            <input id="licenseId" type="text" value={licenseId} onChange={(e) => setLicenseId(e.target.value)} placeholder="e.g. SLMC-LAB-2026-441" className={inputClass} />
                          </Field>
                        </div>
                        <div className="space-y-1.5">
                          <label htmlFor="labAddress" className={labelClass}>Laboratory address<span className="text-rose-500"> *</span></label>
                          <div className="group relative">
                            <span className="pointer-events-none absolute left-1.5 top-1.5 z-10 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-400 transition group-focus-within:bg-blue-50 group-focus-within:text-blue-600 dark:bg-white/5 dark:group-focus-within:text-blue-300">
                              <MapPin className="h-4 w-4" />
                            </span>
                            <textarea id="labAddress" rows={2} value={labAddress} onChange={(e) => setLabAddress(e.target.value)}
                              placeholder="e.g. No. 114, Norris Canal Road, Colombo 10" className={`${inputClass} resize-none py-3`} />
                          </div>
                        </div>
                      </>
                    )}

                    {role === "medical_officer" && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field id="officerId" label="Officer / PHI registration ID" icon={ShieldCheck} required>
                            <input id="officerId" type="text" value={officerId} onChange={(e) => setOfficerId(e.target.value)} placeholder="e.g. PHI-442" className={inputClass} />
                          </Field>
                          <Field id="area" label="Assigned MOH area" icon={MapPin} required>
                            <select id="area" value={assignedArea} onChange={(e) => setAssignedArea(e.target.value)} className={inputClass}>
                              {AREAS.map((area) => <option key={area} value={area}>{area}</option>)}
                            </select>
                          </Field>
                        </div>
                        <Field id="moh" label="Regional MOH office" icon={Building2}>
                          <input id="moh" type="text" value={mohOffice} onChange={(e) => setMohOffice(e.target.value)}
                            placeholder={`e.g. MOH Office - ${assignedArea}`} className={inputClass} />
                        </Field>
                      </>
                    )}
                  </div>
                )}

                <button type="submit" disabled={loading}
                  className="btn-shine flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-blue-600 to-indigo-600 py-4 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 transition hover:-translate-y-0.5 hover:shadow-blue-600/45 active:translate-y-0 disabled:translate-y-0 disabled:opacity-70">
                  {loading
                    ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" /> Creating account…</>
                    : <>Create account <ArrowRight className="h-4 w-4" /></>}
                </button>
              </form>

              <div className="my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500" aria-hidden="true">
                <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" /> Already have an account? <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
              </div>

              <Link href="/login"
                className="group flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3.5 text-sm font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-blue-200 hover:text-blue-700 hover:shadow-lg hover:shadow-blue-900/5 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:border-blue-400/30">
                <LogIn className="h-4 w-4" /> Sign in instead
              </Link>
              </div>
            </div>

            <p className="mt-4 flex shrink-0 items-center justify-center gap-1.5 text-center text-[11px] text-slate-400 dark:text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Doctors are verified with the SLMC before they can prescribe.
            </p>
          </div>
        </main>
      </div>

      {/* ── Visual side (large screens) ── */}
      <AuthScene
        image={registerImage}
        position="object-[50%_30%]"
        eyebrow="Join MediTrack"
        title={<>Hundreds of medicines.<br /><span className="cine-shine">One safe choice.</span></>}
        text="Every medicine is checked against the patient's allergies, age, weight, conditions and current medicines before it reaches the prescription pad."
        chips={[
          { icon: Pill, label: "Dose worked out", value: "15 mg/kg · every 6 h" },
          { icon: ShieldCheck, label: "Doctor approved", value: "Sent to the patient" },
        ]}
        stats={[["6", "Safety checks"], ["4", "Account types"], ["1", "Connected record"]]}
      />
    </div>
  );
}
