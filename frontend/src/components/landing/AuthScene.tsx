import Image, { type StaticImageData } from "next/image";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";

type Chip = { icon: LucideIcon; label: string; value: string };

/** Full-height cinematic photo panel used beside the sign-in and sign-up forms (large screens). */
export function AuthScene({ image, position = "object-center", eyebrow, title, text, chips = [], stats = [] }: {
  image: StaticImageData;
  position?: string;
  eyebrow: string;
  title: ReactNode;
  text: string;
  chips?: Chip[];
  stats?: [string, string][];
}) {
  return (
    <aside data-theme-native aria-hidden="true"
      className="cine-grain relative hidden overflow-clip bg-slate-950 lg:sticky lg:top-0 lg:block lg:h-screen lg:w-1/2">
      <Image src={image} alt="" fill priority placeholder="blur" sizes="50vw" className={`cine-kenburns object-cover ${position}`} />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/45 to-slate-950/30" />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/70 via-transparent to-transparent" />
      <div className="cine-vignette absolute inset-0" />
      <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-blue-600/30 blur-[130px]" />

      {/* Letterbox bars */}
      <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-black/60 to-transparent" />

      <div className="absolute inset-0 z-10 flex flex-col justify-between p-10 text-white xl:p-14">
        <div className="cine-reveal inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold backdrop-blur">
          <Sparkles className="h-3.5 w-3.5 text-sky-300" /> AI clinical decision support
        </div>

        {chips.length > 0 && (
          <div className="flex flex-col items-end gap-3">
            {chips.map(({ icon: Icon, label, value }, i) => (
              <div key={label} className={`cine-reveal ${i === 0 ? "cine-d2" : "cine-d3"} ${i === 0 ? "cine-float" : "cine-float-slow"} flex items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/45 px-4 py-3 shadow-2xl shadow-black/40 backdrop-blur-2xl`}>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><Icon className="h-4.5 w-4.5" /></span>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/55">{label}</p>
                  <p className="text-sm font-bold">{value}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="max-w-lg">
          <p className="cine-reveal cine-d2 text-xs font-semibold uppercase tracking-[0.22em] text-sky-300">{eyebrow}</p>
          <h2 className="cine-reveal cine-d3 mt-3 text-[2.15rem] font-bold leading-[1.1] tracking-tight xl:text-[2.6rem]">{title}</h2>
          <p className="cine-reveal cine-d4 mt-5 text-base leading-relaxed text-slate-300">{text}</p>
          {stats.length > 0 && (
            <div className="cine-reveal cine-d5 mt-8 grid grid-cols-3 gap-3">
              {stats.map(([value, label]) => (
                <div key={label} className="rounded-2xl border border-white/15 bg-white/[0.07] p-4 backdrop-blur-md">
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="mt-0.5 text-xs text-slate-300">{label}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

/** Short photo banner shown above the form on phones and tablets, where the side panel is hidden. */
export function AuthSceneBanner({ image, position = "object-center", caption }: {
  image: StaticImageData; position?: string; caption: string;
}) {
  return (
    <div data-theme-native aria-hidden="true" className="relative mb-5 h-32 shrink-0 overflow-clip rounded-3xl bg-slate-950 shadow-xl shadow-blue-950/20 lg:hidden">
      <Image src={image} alt="" fill placeholder="blur" sizes="100vw" className={`cine-kenburns object-cover ${position}`} />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
      <p className="absolute bottom-4 left-5 right-5 text-sm font-semibold text-white">{caption}</p>
    </div>
  );
}
