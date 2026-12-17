import Image from "next/image";
import Link from "next/link";
import checkupImage from "../../../public/images/doctor-checkup.jpg";
import blisterImage from "../../../public/images/medicines-blister.jpg";
import pharmacistImage from "../../../public/images/pharmacist.jpg";
import pillsImage from "../../../public/images/medicines-pills.jpg";
import {
  Activity, ArrowRight, BadgeCheck, Ban, BookOpenCheck, ClipboardCheck, FileCheck2, FlaskConical, HeartHandshake,
  HelpCircle, History, Layers, LockKeyhole, Mic, Network, PenLine, Radar, ShieldCheck, Stethoscope, User, UserCog, Users,
} from "lucide-react";
import { BrandMark } from "./BrandMark";

const container = "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8";
const cardBase = "rounded-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900/60";

function SectionHeading({ eyebrow, title, children, center = false, onBrand = false }: {
  eyebrow: string; title: React.ReactNode; children?: React.ReactNode; center?: boolean; onBrand?: boolean;
}) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${onBrand ? "text-blue-200" : "text-blue-600 dark:text-blue-400"}`}>{eyebrow}</p>
      <h2 className={`mt-3 text-[1.75rem] font-bold leading-tight tracking-tight sm:text-4xl ${onBrand ? "text-white" : "text-slate-950 dark:text-white"}`}>{title}</h2>
      {children && <p className={`mt-4 text-base leading-relaxed ${onBrand ? "text-blue-100/90 dark:text-slate-300" : "text-slate-600 dark:text-slate-400"}`}>{children}</p>}
    </div>
  );
}

/* ─── Roles strip ─────────────────────────────────────────────────────────── */
export function RolesStrip() {
  const roles = [
    { icon: Stethoscope, label: "Doctors" }, { icon: User, label: "Patients" }, { icon: FlaskConical, label: "Laboratory" },
    { icon: Radar, label: "Medical officers" }, { icon: UserCog, label: "Administrators" },
  ];
  return (
    <section className="border-y border-slate-200 bg-white dark:border-white/10 dark:bg-slate-950">
      <div className={`${container} flex flex-col items-center gap-5 py-9 lg:flex-row lg:justify-between`}>
        <p className="text-center text-sm font-medium text-slate-500 dark:text-slate-400">One platform for everyone in the care loop</p>
        <ul className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
          {roles.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200"><Icon className="h-4 w-4 text-blue-500" />{label}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ─── Platform pillars ────────────────────────────────────────────────────── */
export function Platform() {
  const pillars = [
    {
      icon: Mic, tint: "from-blue-500 to-blue-700", title: "Voice consultation intelligence",
      text: "The consultation is analysed as it happens into structured symptoms, reported allergies, current medicines and a proposed diagnosis.",
      points: ["Speech turned into structured clinical notes", "Allergies and medicines picked up from speech", "Hands over straight into the prescription workspace"],
    },
    {
      icon: ShieldCheck, tint: "from-indigo-500 to-indigo-700", title: "Explainable prescription intelligence",
      text: "Medicines for the confirmed diagnosis are ranked and screened against the patient's allergies, age, weight, conditions and current medicines.",
      points: ["Calculated, weight-based doses", "Safety checks with reasons", "Doctor approves every prescription"],
    },
    {
      icon: Radar, tint: "from-sky-500 to-blue-600", title: "Outbreak & exposure awareness",
      text: "Doctors and medical officers see emerging disease activity, and exposure risk is checked from location history to support early public-health action.",
      points: ["Outbreak radar for doctors", "Location-based exposure checks", "Medical officer notices"],
    },
    {
      icon: Network, tint: "from-violet-500 to-indigo-600", title: "Connected patient records",
      text: "Appointments, the doctor's live queue, laboratory results and family health profiles stay linked to the patient, not scattered across paper.",
      points: ["Online booking and live queue", "Lab results on the patient record", "Family health profiles"],
    },
  ];
  return (
    <section id="platform" className="scroll-mt-20 bg-white py-20 sm:py-28 dark:bg-slate-950">
      <div className={container}>
        <SectionHeading eyebrow="The platform" title="Four capabilities, one connected clinical flow">
          Each part works on its own, and together they take a patient from booking to a doctor-approved prescription.
        </SectionHeading>
        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {pillars.map(({ icon: Icon, tint, title, text, points }) => (
            <article key={title} className={`${cardBase} p-6 transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-900/5 sm:p-7 dark:hover:border-blue-400/30`}>
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${tint} text-white shadow-lg shadow-blue-600/20`}><Icon className="h-5 w-5" /></span>
              <h3 className="mt-5 text-lg font-semibold text-slate-950 dark:text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
              <ul className="mt-5 space-y-2">
                {points.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />{p}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Workflow ────────────────────────────────────────────────────────────── */
export function Workflow() {
  const steps = [
    { icon: Users, title: "Patient joins the queue", text: "Booked online; the doctor sees them in the live consultation queue." },
    { icon: Mic, title: "Consultation is analysed", text: "Speech becomes structured symptoms, allergies and medicines." },
    { icon: ClipboardCheck, title: "Doctor confirms", text: "Allergies, medicines, weight and conditions reviewed; diagnosis confirmed." },
    { icon: Layers, title: "Medicines are screened", text: "Candidates ranked, each with a calculated dose and safety checks." },
    { icon: FileCheck2, title: "Prescription approved", text: "The doctor edits, overrides with a reason if needed, and approves." },
  ];
  return (
    <section id="workflow" className="scroll-mt-20 border-y border-slate-200 bg-slate-50 py-20 sm:py-28 dark:border-white/10 dark:bg-slate-900/40">
      <div className={container}>
        <SectionHeading eyebrow="How it works" title="Five steps, always in the doctor's hands" center>
          Each step unlocks only when the one before it is complete, so nothing is skipped and nothing is filled in silently.
        </SectionHeading>
        <ol className="relative mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
          <div className="absolute left-[10%] right-[10%] top-6 hidden h-px bg-gradient-to-r from-transparent via-blue-300 to-transparent lg:block dark:via-blue-500/40" aria-hidden="true" />
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative flex gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 lg:block lg:bg-transparent lg:p-0 lg:text-center lg:shadow-none lg:ring-0 dark:bg-slate-900/70 dark:ring-white/10 lg:dark:bg-transparent">
              <span className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/25 lg:mx-auto"><Icon className="h-5 w-5" /></span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 lg:mt-5 dark:text-blue-400">Step {i + 1}</p>
                <h3 className="mt-1 text-base font-semibold text-slate-950 dark:text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ─── Safety ──────────────────────────────────────────────────────────────── */
export function Safety() {
  const checks = [
    { title: "Allergy", text: "Brand names and drug groups, so a Brufen allergy also blocks ibuprofen." },
    { title: "Age & dose", text: "Age limits, weight bands and a calculated dose capped at the maximum." },
    { title: "Diagnosis", text: "Exclusions for the disease, such as NSAIDs in chickenpox." },
    { title: "Conditions", text: "Asthma, pregnancy, kidney and liver disease, confirmed at each visit." },
    { title: "Interactions", text: "With current medicines and with everything else on the prescription." },
    { title: "Duplicates", text: "The same medicine or group already taken, like hidden paracetamol." },
  ];
  const principles = [
    { icon: HelpCircle, title: "Unknown is never safe", text: "Missing facts raise a warning instead of passing quietly." },
    { icon: Ban, title: "Allergy blocks are final", text: "A medicine the patient is allergic to cannot be prescribed." },
    { icon: PenLine, title: "Overrides need a reason", text: "Other blocks can be overridden only with a written reason that stays on record." },
  ];
  return (
    <section id="safety" className="relative scroll-mt-20 overflow-hidden bg-gradient-to-br from-blue-700 via-indigo-700 to-indigo-900 py-20 text-white sm:py-28 dark:from-slate-950 dark:via-[#0d1631] dark:to-indigo-950">
      <div className="pointer-events-none absolute -right-32 -top-20 h-[420px] w-[420px] rounded-full bg-sky-400/25 blur-[130px] dark:bg-blue-600/20" aria-hidden="true" />
      <div className={`relative ${container} grid gap-12 lg:grid-cols-12 lg:gap-14`}>
        <div className="lg:col-span-5">
          <SectionHeading eyebrow="Safety first" title="Every medicine is safety-checked before it reaches the pad" onBrand>
            Every candidate medicine is screened against the patient&apos;s reviewed record for this visit, and blocked medicines are shown separately with the reason.
          </SectionHeading>
          <ul className="mt-9 space-y-5">
            {principles.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10"><Icon className="h-4.5 w-4.5 text-white" /></span>
                <div><p className="font-semibold">{title}</p><p className="mt-0.5 text-sm text-blue-100/80 dark:text-slate-400">{text}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          {checks.map(({ title, text }, i) => (
            <div key={title} className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur transition hover:bg-white/15 sm:p-6 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-blue-400/30">
              <div className="flex items-center justify-between">
                <p className="font-semibold">{title}</p>
                <span className="font-mono text-xs text-blue-200/80 dark:text-slate-500">0{i + 1}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-blue-100/85 dark:text-slate-400">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Explainability ──────────────────────────────────────────────────────── */
export function Explainability() {
  const rows = [
    { check: "Allergy", text: "No match with the recorded allergies.", tone: "ok" },
    { check: "Age & dose", text: "8 years, 24.5 kg: 15 mg/kg every 6 hours, max 1,470 mg in 24 hours.", tone: "ok" },
    { check: "Conditions", text: "Asthma / COPD confirmed: no conflict for this medicine.", tone: "ok" },
    { check: "Interactions", text: "Warfarin (current medicine): may raise INR, monitor.", tone: "warn" },
  ];
  return (
    <section className="bg-white py-20 sm:py-28 dark:bg-slate-950">
      <div className={`${container} grid items-center gap-12 lg:grid-cols-2 lg:gap-14`}>
        <div className="order-2 lg:order-1">
          <div className="rounded-3xl border border-slate-200 bg-gradient-to-b from-blue-50/60 to-white p-5 shadow-xl shadow-blue-900/5 sm:p-6 dark:border-white/10 dark:from-slate-900 dark:to-slate-900/60 dark:shadow-black/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-950 dark:text-white">Paracetamol <span className="font-normal text-slate-500 dark:text-slate-400">· Fever and body aches</span></p>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">Review warnings</span>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300"><HelpCircle className="h-3.5 w-3.5" /> Why this medicine?</p>
            <ul className="mt-3 space-y-2.5">
              {rows.map((r) => (
                <li key={r.check} className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{r.check}</p>
                  <p className={`mt-0.5 text-sm ${r.tone === "warn" ? "text-amber-800 dark:text-amber-300" : "text-slate-600 dark:text-slate-400"}`}>{r.text}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Illustrative example</p>
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <SectionHeading eyebrow="Explainable by design" title="Every suggestion comes with its reasons">
            Doctors don&apos;t have to trust a score. Each medicine shows why it was suggested, every check that ran and what it found,
            the calculation behind the dose, and the formulary version it was checked against.
          </SectionHeading>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {[
              { icon: BookOpenCheck, title: "Versioned formulary", text: "Doses and safety rules live in a versioned formulary with cited sources." },
              { icon: Activity, title: "Recorded decisions", text: "Warnings accepted and overrides made stay with the prescription." },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-slate-200 p-5 dark:border-white/10 dark:bg-slate-900/50">
                <Icon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <p className="mt-3 font-semibold text-slate-950 dark:text-white">{title}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── Roles ───────────────────────────────────────────────────────────────── */
export function Roles() {
  const roles = [
    { icon: Stethoscope, title: "Doctors", items: ["Live consultation queue", "Voice consultation analysis", "Safety-screened prescribing", "Outbreak radar"] },
    { icon: HeartHandshake, title: "Patients", items: ["Book with available doctors", "Track appointments", "Family health profiles", "Download prescriptions"] },
    { icon: FlaskConical, title: "Laboratory", items: ["Add results to the patient record", "Results visible to the treating doctor"] },
    { icon: Radar, title: "Medical officers", items: ["Area disease overview", "Exposure insights", "Public-health notices"] },
  ];
  return (
    <section id="roles" className="scroll-mt-20 border-t border-slate-200 bg-slate-50 py-20 sm:py-28 dark:border-white/10 dark:bg-slate-900/40">
      <div className={container}>
        <SectionHeading eyebrow="Who it's for" title="A dedicated workspace for every role" center>
          Each person signs in to the tools they need, and nothing more.
        </SectionHeading>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {roles.map(({ icon: Icon, title, items }) => (
            <article key={title} className={`${cardBase} p-6 shadow-sm`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-semibold text-slate-950 dark:text-white">{title}</h3>
              <ul className="mt-3 space-y-2">
                {items.map((item) => <li key={item} className="text-sm text-slate-600 dark:text-slate-400">{item}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Trust ───────────────────────────────────────────────────────────────── */
export function Trust() {
  const items = [
    { icon: BadgeCheck, title: "Verified doctors", text: "Doctors are checked against their SLMC registration and approved before they can prescribe." },
    { icon: LockKeyhole, title: "Role-based access", text: "Every account sees only its own tools, and doctors see only the patients in their own queue." },
    { icon: History, title: "Every decision on record", text: "Reviewed history, confirmed diagnoses and overrides are recorded with who made them and when." },
    { icon: Stethoscope, title: "The doctor decides", text: "Nothing is confirmed automatically. Suggestions support the doctor's judgement, never replace it." },
  ];
  const conditions = ["Influenza", "Chickenpox", "Measles", "Mumps", "Viral conjunctivitis", "Viral gastroenteritis"];
  return (
    <section id="trust" className="scroll-mt-20 bg-white py-20 sm:py-28 dark:bg-slate-950">
      <div className={container}>
        <SectionHeading eyebrow="Built for trust" title="Clinical safety, privacy and accountability built in" center />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {items.map(({ icon: Icon, title, text }) => (
            <div key={title} className={`${cardBase} p-6`}>
              <Icon className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              <p className="mt-4 font-semibold text-slate-950 dark:text-white">{title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-col gap-4 rounded-3xl border border-blue-100 bg-blue-50/60 p-6 sm:flex-row sm:items-center sm:justify-between dark:border-blue-400/15 dark:bg-blue-500/5">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Prescription intelligence covers</p>
          <ul className="flex flex-wrap gap-2">
            {conditions.map((c) => <li key={c} className="rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-medium text-blue-800 dark:border-blue-400/20 dark:bg-slate-900 dark:text-blue-200">{c}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ─── Three scenes (cinematic film strip) ─────────────────────────────────── */
export function Scenes() {
  const scenes = [
    {
      image: checkupImage, position: "object-[30%_center]", label: "Scene 01", title: "The consultation",
      text: "The doctor examines and talks with the patient. Symptoms, allergies and current medicines are picked up from the conversation.",
    },
    {
      image: blisterImage, position: "object-center", label: "Scene 02", title: "The medicine shelf",
      text: "Every candidate medicine is screened for allergy, age and dose, conditions, interactions and duplicates.",
    },
    {
      image: pharmacistImage, position: "object-[50%_35%]", label: "Scene 03", title: "The final check",
      text: "The doctor reads the reasons, adjusts if needed and approves. The patient downloads the signed prescription.",
    },
  ];
  return (
    <section data-theme-native className="cine-grain relative overflow-hidden bg-slate-950 py-20 text-white sm:py-28">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/4 top-0 h-[420px] w-[420px] rounded-full bg-blue-600/15 blur-[140px]" />
        <div className="absolute -right-20 bottom-0 h-[380px] w-[380px] rounded-full bg-indigo-600/15 blur-[140px]" />
      </div>
      <div className={`relative z-10 ${container}`}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading eyebrow="In three scenes" title="From the bedside to the medicine shelf" onBrand>
            The same visit, seen the way a doctor lives it: listen, screen, decide.
          </SectionHeading>
          <Link href="/register" className="group inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-5 py-2.5 text-sm font-semibold backdrop-blur transition hover:bg-white/15">
            Start with an account <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {scenes.map(({ image, position, label, title, text }) => (
            <figure key={title} className="group relative h-[440px] overflow-hidden rounded-[1.75rem] border border-white/10 bg-slate-900 shadow-2xl shadow-black/50">
              <Image src={image} alt="" fill sizes="(min-width: 768px) 33vw, 100vw" placeholder="blur"
                className={`object-cover ${position} transition duration-[1.6s] ease-out group-hover:scale-110`} />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-slate-950/10" />
              {/* Letterbox bars */}
              <div className="absolute inset-x-0 top-0 h-6 bg-black/50" />
              <span className="absolute left-5 top-1.5 font-mono text-[10px] uppercase tracking-[0.3em] text-white/60">{label}</span>
              <figcaption className="absolute inset-x-0 bottom-0 p-6">
                <h3 className="text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── CTA + footer ────────────────────────────────────────────────────────── */
export function CallToAction() {
  return (
    <section className="bg-white py-20 sm:py-24 dark:bg-slate-950">
      <div className={container}>
        <div data-theme-native className="cine-grain relative isolate overflow-hidden rounded-[2rem] px-6 py-16 text-center text-white shadow-2xl shadow-blue-950/30 sm:px-16 sm:py-20">
          <div className="absolute inset-0 -z-10" aria-hidden="true">
            <Image src={pillsImage} alt="" fill sizes="(min-width: 1280px) 1216px, 100vw" placeholder="blur" className="object-cover object-center" />
            <div className="absolute inset-0 bg-gradient-to-br from-blue-950/90 via-slate-950/85 to-indigo-950/90" />
            <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-sky-400/25 blur-[110px]" />
            <div className="absolute -bottom-24 -right-10 h-80 w-80 rounded-full bg-indigo-500/30 blur-[110px]" />
          </div>
          <div className="relative z-10">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-300">Ready when you are</p>
            <h2 className="mx-auto mt-4 max-w-2xl text-[1.9rem] font-bold leading-tight tracking-tight sm:text-5xl">
              Hundreds of medicines. <span className="cine-shine">One safe choice</span> for this patient.
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-blue-100/85">Sign in with your doctor, patient, laboratory or medical officer account, or create one in a minute.</p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/login" className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-blue-700 shadow-lg transition hover:-translate-y-0.5 hover:bg-blue-50">
                Sign in <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link href="/register" className="inline-flex items-center justify-center rounded-full border border-white/30 bg-white/10 px-7 py-3.5 text-sm font-semibold backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/20">
                Create an account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  const columns = [
    {
      title: "Platform",
      links: [
        { href: "#platform", label: "Capabilities" },
        { href: "#workflow", label: "How it works" },
        { href: "#safety", label: "Safety checks" },
        { href: "#roles", label: "Who it's for" },
        { href: "#trust", label: "Trust & privacy" },
      ],
    },
    {
      title: "Portals",
      links: [
        { href: "/login", label: "Doctor portal" },
        { href: "/login", label: "Patient portal" },
        { href: "/login", label: "Laboratory portal" },
        { href: "/login", label: "Medical officer portal" },
        { href: "/register", label: "Create an account" },
      ],
    },
  ];
  const conditions = ["Influenza", "Chickenpox", "Measles", "Mumps", "Viral conjunctivitis", "Viral gastroenteritis"];
  const promises = [
    { icon: Stethoscope, text: "Every prescription approved by a doctor" },
    { icon: ShieldCheck, text: "Six safety checks on every medicine" },
    { icon: BadgeCheck, text: "Doctors verified against SLMC registration" },
  ];
  return (
    <footer data-theme-native className="relative overflow-hidden bg-slate-950 text-slate-300">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-blue-700/20 blur-[150px]" />
        <div className="absolute -bottom-40 right-0 h-[420px] w-[420px] rounded-full bg-indigo-700/20 blur-[150px]" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/40 to-transparent" />
      </div>

      <div className={`relative ${container}`}>
        {/* Statement row */}
        <div className="flex flex-col gap-6 border-b border-white/10 py-14 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-2xl text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">
            Safer prescriptions start with a conversation.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/register" className="group inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500">
              Get started <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link href="/login" className="inline-flex items-center justify-center rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10">
              Sign in
            </Link>
          </div>
        </div>

        {/* Link columns */}
        <div className="grid gap-12 py-14 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link href="/" className="flex items-center gap-2.5" aria-label="MediTrack home">
              <BrandMark className="h-10 w-10" />
              <span>
                <span className="block text-lg font-bold tracking-tight text-white">MediTrack</span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Clinical intelligence</span>
              </span>
            </Link>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-slate-400">
              AI clinical decision support that turns the consultation into a safety-checked, explainable prescription,
              with the doctor in control at every step.
            </p>
            <ul className="mt-6 space-y-2.5">
              {promises.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2.5 text-sm text-slate-300">
                  <Icon className="h-4 w-4 shrink-0 text-sky-400" />{text}
                </li>
              ))}
            </ul>
          </div>

          {columns.map((col) => (
            <nav key={col.title} className="lg:col-span-2" aria-label={col.title}>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white">{col.title}</p>
              <ul className="mt-5 space-y-3">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm text-slate-400 transition hover:text-white">{link.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="lg:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white">Prescribing support for</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {conditions.map((c) => (
                <li key={c} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300">{c}</li>
              ))}
            </ul>
            <div className="mt-7 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-white"><HeartHandshake className="h-4 w-4 text-rose-300" /> For patients</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Book with an available doctor, follow your queue, and download every prescription your doctor approves.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col gap-3 border-t border-white/10 py-6 text-xs text-slate-500 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} MediTrack. Clinical decision support: every prescription is reviewed and approved by a doctor.</p>
          <p>Not for emergencies. In an emergency, call 1990 (Suwa Seriya ambulance).</p>
        </div>
      </div>
    </footer>
  );
}
