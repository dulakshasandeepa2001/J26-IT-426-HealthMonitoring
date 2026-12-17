import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Ban, Check, CheckCircle2, ChevronDown, Mic, PlayCircle, ShieldCheck, Sparkles } from "lucide-react";
import heroImage from "../../../public/images/doctor-bedside.jpg";
import pillsImage from "../../../public/images/medicines-pills.jpg";

const WAVE = [10, 18, 12, 24, 16, 28, 20, 12, 22, 30, 16, 26, 14, 22, 10, 18, 26];
const glass = "rounded-2xl border border-white/15 bg-slate-950/45 shadow-2xl shadow-black/40 backdrop-blur-2xl";
const CONDITIONS = ["Influenza", "Chickenpox", "Measles", "Mumps", "Viral conjunctivitis", "Viral gastroenteritis"];
const STATS = [
  ["6", "Safety checks on every medicine"],
  ["5", "Guided steps, queue to prescription"],
  ["6", "Conditions with full prescribing support"],
  ["100%", "Prescriptions approved by a doctor"],
];

/** Floating product glimpses over the photograph (large screens). */
function HeroCards() {
  return (
    <div className="relative mx-auto hidden h-[540px] w-full max-w-[440px] lg:block">
      {/* Live consultation */}
      <div className={`${glass} cine-reveal cine-d3 absolute -left-14 bottom-[248px] w-60 p-4`}>
        <div className="cine-float">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-sky-400" /></span>
            Live consultation
          </p>
          <div className="mt-3 flex h-8 items-center gap-[3px]" aria-hidden="true">
            <Mic className="mr-1.5 h-3.5 w-3.5 shrink-0 text-white/50" />
            {WAVE.map((h, i) => (
              <span key={i} className="w-[3px] shrink-0 rounded-full bg-gradient-to-t from-blue-500 to-sky-300" style={{ height: `${h}px`, opacity: 0.45 + (i % 4) * 0.14 }} />
            ))}
          </div>
          <p className="mt-2 text-[11px] font-medium text-white/60">Symptoms picked up</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {["Fever · 2 days", "Body aches", "Dry cough"].map((s) => (
              <span key={s} className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-100">{s}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Diagnosis confirmed */}
      <div className={`${glass} cine-reveal cine-d4 absolute -right-6 bottom-[248px] flex items-center gap-3 px-4 py-3`}>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><CheckCircle2 className="h-5 w-5" /></span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-white/55">Diagnosis confirmed</p>
          <p className="text-sm font-bold text-white">Influenza · age 8 · 24.5 kg</p>
        </div>
      </div>

      {/* Safety-screened ranking with a medicine still */}
      <div className={`${glass} cine-reveal cine-d5 absolute bottom-0 right-0 w-[330px] overflow-hidden`}>
        <div className="cine-float-slow">
          <div className="relative h-24 w-full">
            <Image src={pillsImage} alt="" fill sizes="340px" className="object-cover object-center" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/40 to-transparent" />
            <p className="absolute bottom-2.5 left-4 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-200">
              <Sparkles className="h-3.5 w-3.5" /> Safety-screened ranking
            </p>
          </div>
          <div className="space-y-2 p-4 pt-3">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.07] px-3 py-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-500 text-[10px] font-bold">1</span>Oseltamivir
              </p>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300"><Check className="h-3 w-3" />6/6 checks</span>
            </div>
            <p className="px-1 text-[11px] text-white/55">60 mg · twice daily · 5 days</p>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-500/10 px-3 py-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-rose-100"><Ban className="h-4 w-4 text-rose-400" />Zanamivir</p>
              <span className="text-[10px] font-bold text-rose-300">Blocked · Asthma</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Hero() {
  return (
    <section data-theme-native className="cine-grain relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-slate-950 text-white">
      {/* Scene */}
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        {/* Photo sits on the right on large screens so the doctor and patient stay visible beside the headline. */}
        <div className="absolute inset-0 overflow-hidden lg:left-[34%]">
          <Image src={heroImage} alt="" fill priority placeholder="blur" sizes="(min-width: 1024px) 66vw, 100vw"
            className="cine-kenburns object-cover object-[60%_30%]" />
        </div>
        <div className="absolute inset-0 bg-slate-950/65 lg:hidden" />
        <div className="absolute inset-0 hidden bg-gradient-to-r from-slate-950 from-35% via-slate-950/45 via-55% to-transparent to-85% lg:block" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/60" />
        <div className="absolute inset-0 bg-blue-950/20 mix-blend-multiply" />
        <div className="cine-vignette absolute inset-0 opacity-70" />
        <div className="absolute -left-40 top-1/3 h-[520px] w-[520px] rounded-full bg-blue-600/25 blur-[150px]" />
        <div className="absolute -right-20 -top-32 h-[420px] w-[420px] rounded-full bg-indigo-500/20 blur-[140px]" />
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 items-center gap-12 px-4 pb-12 pt-32 sm:px-6 lg:grid-cols-12 lg:px-8 lg:pt-36">
        <div className="lg:col-span-7">
          <p className="cine-reveal inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-blue-100 backdrop-blur">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-300" /> AI clinical decision support · Sri Lanka
          </p>
          <h1 className="cine-reveal cine-d1 mt-7 text-[2.5rem] font-bold leading-[1.04] tracking-tight drop-shadow-[0_4px_30px_rgba(2,6,23,0.6)] min-[400px]:text-5xl sm:text-6xl lg:text-[3.9rem] xl:text-[4.25rem]">
            Every patient.
            <br />
            Every medicine.
            <br />
            <span className="cine-shine">Checked before</span>
            <br />
            <span className="cine-shine">it&apos;s prescribed.</span>
          </h1>
          <p className="cine-reveal cine-d2 mt-7 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            MediTrack listens to the consultation, picks up symptoms, allergies and current medicines, and ranks
            treatment for the doctor&apos;s confirmed diagnosis, with the dose worked out and every safety check explained.
            The doctor approves every prescription.
          </p>
          <div className="cine-reveal cine-d3 mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/login" className="group inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-2xl shadow-blue-600/40 transition hover:-translate-y-0.5 hover:bg-blue-500">
              Sign in to the portal <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a href="#workflow" className="group inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-7 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/15">
              <PlayCircle className="h-4 w-4 text-sky-300" /> See how it works
            </a>
          </div>
          <p className="cine-reveal cine-d4 mt-6 text-xs text-slate-400">
            New here? <Link href="/register" className="font-semibold text-sky-300 underline-offset-4 hover:underline">Create a patient, doctor, laboratory or medical officer account</Link>
          </p>
        </div>
        <div className="lg:col-span-5">
          <HeroCards />
        </div>
      </div>

      {/* Credits strip */}
      <div className="relative z-10 border-t border-white/10 bg-slate-950/50 backdrop-blur-md">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-5 px-4 py-6 sm:px-6 lg:grid-cols-4 lg:px-8">
          {STATS.map(([value, label], i) => (
            <div key={label} className={`cine-reveal cine-d${Math.min(i + 3, 6)} flex flex-col gap-1`}>
              <dt className="text-[11px] leading-snug text-slate-400">{label}</dt>
              <dd className="order-first text-2xl font-bold tracking-tight sm:text-3xl">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="overflow-hidden border-t border-white/5 py-3" aria-hidden="true">
          <div className="cine-marquee flex w-max gap-10 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.22em] text-white/35">
            {[...CONDITIONS, ...CONDITIONS, ...CONDITIONS, ...CONDITIONS].map((c, i) => (
              <span key={i} className="flex items-center gap-10">{c}<span className="h-1 w-1 rounded-full bg-sky-400/60" /></span>
            ))}
          </div>
        </div>
      </div>

      <a href="#platform" aria-label="Scroll to the platform overview"
        className="absolute bottom-40 right-6 z-10 hidden h-12 w-7 items-start justify-center rounded-full border border-white/25 pt-2 text-white/70 xl:flex">
        <ChevronDown className="cine-scroll-cue h-4 w-4" />
      </a>
    </section>
  );
}
