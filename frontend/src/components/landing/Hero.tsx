import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Ban, Check, CheckCircle2, Mic, ShieldCheck, Sparkles } from "lucide-react";
import heroImage from "../../../public/images/hero-clinician.jpg";

const WAVE = [10, 18, 12, 24, 16, 28, 20, 12, 22, 30, 16, 26, 14, 22, 10, 18, 26];
const glass = "rounded-2xl border border-white/70 bg-white/90 shadow-2xl shadow-blue-950/20 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/85 dark:shadow-black/50";

function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[560px] pb-10 sm:pb-6 lg:pb-0">
      <div className="absolute -inset-6 rounded-[3rem] bg-gradient-to-tr from-blue-500/30 via-indigo-500/20 to-sky-400/30 blur-3xl dark:from-blue-600/30 dark:via-indigo-600/25 dark:to-sky-500/10" aria-hidden="true" />

      {/* Photo frame */}
      <div className="relative rounded-[2.25rem] bg-gradient-to-br from-blue-500 via-indigo-500 to-blue-700 p-[3px] shadow-2xl shadow-blue-900/25">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[2.1rem] bg-slate-200 dark:bg-slate-800 sm:aspect-[5/6]">
          <Image src={heroImage} alt="Clinician explaining results on a tablet next to a medical imaging screen" fill priority placeholder="blur"
            sizes="(min-width: 1024px) 560px, 92vw" className="object-cover object-[60%_center]" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/0 to-slate-950/10" aria-hidden="true" />

          {/* Diagnosis confirmed (top right, inside the photo) */}
          <div className={`${glass} absolute right-3 top-3 flex items-center gap-2.5 px-3 py-2.5 sm:right-4 sm:top-4`}>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="h-4.5 w-4.5" /></span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Diagnosis confirmed</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Influenza</p>
            </div>
          </div>

          {/* Patient context (bottom left, inside the photo, clear of the ranking card) */}
          <div className="absolute left-3 top-20 flex flex-col items-start gap-1.5 sm:bottom-4 sm:left-4 sm:top-auto">
            {["Age 8 · 24.5 kg", "No known allergies", "Asthma noted"].map((t) => (
              <span key={t} className="rounded-full border border-white/25 bg-slate-950/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">{t}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Live consultation (floats over the left edge on larger screens) */}
      <div className={`${glass} absolute -left-2 top-[18%] hidden w-60 p-4 sm:block lg:-left-14`}>
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-300">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" /></span>
          Live consultation
        </p>
        <div className="mt-3 flex h-8 items-center gap-[3px]" aria-hidden="true">
          <Mic className="mr-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          {WAVE.map((h, i) => (
            <span key={i} className="w-[3px] shrink-0 rounded-full bg-gradient-to-t from-blue-600 to-indigo-400" style={{ height: `${h}px`, opacity: 0.5 + (i % 4) * 0.13 }} />
          ))}
        </div>
        <p className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">Symptoms picked up</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {["Fever · 2 days", "Body aches", "Dry cough"].map((s) => (
            <span key={s} className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-400/10 dark:text-blue-200">{s}</span>
          ))}
        </div>
      </div>

      {/* Safety-screened ranking (bottom, overlapping the frame) */}
      <div className={`${glass} absolute -bottom-2 right-3 w-[min(19rem,calc(100%-1.5rem))] p-4 sm:-bottom-6 lg:-right-10`}>
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-300">
          <Sparkles className="h-3.5 w-3.5" /> Safety-screened ranking
        </p>
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-[10px] font-bold text-white">1</span>Oseltamivir
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"><Check className="h-3 w-3" />6/6 checks</span>
          </div>
          <p className="px-1 text-[11px] text-slate-500 dark:text-slate-400">60 mg · twice daily · 5 days</p>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2 dark:bg-rose-500/10">
            <p className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-100"><Ban className="h-4 w-4 text-rose-500" />Zanamivir</p>
            <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300">Blocked · Asthma</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-blue-50/80 via-slate-50 to-white dark:from-slate-950 dark:via-[#0b1226] dark:to-slate-950">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -top-40 right-0 h-[520px] w-[520px] rounded-full bg-blue-300/30 blur-[140px] dark:bg-blue-600/25" />
        <div className="absolute -bottom-40 left-0 h-[480px] w-[480px] rounded-full bg-indigo-200/40 blur-[140px] dark:bg-indigo-600/25" />
        <div className="absolute inset-0 opacity-[0.35] [background-image:linear-gradient(to_right,rgb(148_163_184/0.18)_1px,transparent_1px),linear-gradient(to_bottom,rgb(148_163_184/0.18)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_72%)] dark:opacity-[0.5]" />
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:pb-28 lg:pt-24">
        <div className="lg:col-span-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-blue-700 shadow-sm shadow-blue-500/10 backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-300" /> AI clinical decision support
          </p>
          <h1 className="mt-6 text-[2.35rem] font-bold leading-[1.06] tracking-tight text-slate-950 min-[400px]:text-[2.6rem] sm:text-6xl lg:text-[4.1rem] dark:text-white">
            From conversation
            <br />
            to a{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 bg-clip-text text-transparent dark:from-blue-400 dark:via-indigo-300 dark:to-sky-300">safe prescription.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
            MediTrack listens to the consultation, structures what the patient said, and ranks medicines for the
            doctor&apos;s confirmed diagnosis, with every safety check and its reason shown. The doctor stays in control at every step.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/login" className="group inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-7 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 transition hover:-translate-y-0.5 hover:bg-blue-700">
              Sign in to the portal <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link href="/register" className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-7 py-3.5 text-sm font-semibold text-slate-800 shadow-md shadow-slate-900/5 transition hover:-translate-y-0.5 hover:border-slate-300 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10">
              Create an account
            </Link>
          </div>
          <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-slate-200 pt-7 sm:gap-6 dark:border-white/10">
            {[["6", "Safety checks per medicine"], ["5", "Steps from queue to prescription"], ["4", "Connected capabilities"]].map(([value, label]) => (
              <div key={label} className="flex flex-col gap-1">
                <dt className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="order-first text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="lg:col-span-6">
          <HeroVisual />
        </div>
      </div>
    </section>
  );
}
