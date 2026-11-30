// Generates src/app/legacy-dark.css: dark-mode colour mappings for pages written with
// light-only Tailwind classes (dashboards, register). Run: node scripts/build-legacy-dark-css.mjs
//
// Scope: elements inside [data-legacy-dark] while <html> has the "dark" class, on screen only
// (printing stays light). Anything inside [data-theme-native] is skipped: those components
// (Navbar, theme toggle, landing, login) have their own dark: styles.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/app/legacy-dark.css", import.meta.url));

// Dark palette (matches the landing page in dark mode).
const PAGE = "#070d1c";
const SURFACE = "#0f172a";      // was white
const SUBTLE = "#131d33";       // was slate-50 / gray-50
const MUTED = "#1b2740";        // was slate-100 / gray-100
const STRONG = "#26334d";       // was slate-200 / gray-200
const BORDER = "rgba(148, 163, 184, 0.18)";
const TEXT = { strong: "#f1f5f9", body: "#cbd5e1", soft: "#a3b1c6", faint: "#8b9ab0" };

// Tailwind hues: rgb of the 500 shade (for tints) and the 200/300/400 shades (for text on dark).
const HUES = {
  blue: ["59,130,246", "#bfdbfe", "#93c5fd", "#60a5fa"],
  indigo: ["99,102,241", "#c7d2fe", "#a5b4fc", "#818cf8"],
  purple: ["168,85,247", "#e9d5ff", "#d8b4fe", "#c084fc"],
  violet: ["139,92,246", "#ddd6fe", "#c4b5fd", "#a78bfa"],
  sky: ["14,165,233", "#bae6fd", "#7dd3fc", "#38bdf8"],
  cyan: ["6,182,212", "#a5f3fc", "#67e8f9", "#22d3ee"],
  teal: ["20,184,166", "#99f6e4", "#5eead4", "#2dd4bf"],
  emerald: ["16,185,129", "#a7f3d0", "#6ee7b7", "#34d399"],
  green: ["34,197,94", "#bbf7d0", "#86efac", "#4ade80"],
  lime: ["132,204,22", "#d9f99d", "#bef264", "#a3e635"],
  amber: ["245,158,11", "#fde68a", "#fcd34d", "#fbbf24"],
  yellow: ["234,179,8", "#fef08a", "#fde047", "#facc15"],
  orange: ["249,115,22", "#fed7aa", "#fdba74", "#fb923c"],
  red: ["239,68,68", "#fecaca", "#fca5a5", "#f87171"],
  rose: ["244,63,94", "#fecdd3", "#fda4af", "#fb7185"],
  pink: ["236,72,153", "#fbcfe8", "#f9a8d4", "#f472b6"],
  fuchsia: ["217,70,239", "#f5d0fe", "#f0abfc", "#e879f9"],
};

const esc = (cls) => cls.replace(/[:/.[\]]/g, (c) => `\\${c}`);
// Every rule targets elements in a legacy page that are not inside a theme-native component.
const SCOPE = "html.dark [data-legacy-dark] :not([data-theme-native], [data-theme-native] *)";
// A class and its opacity variants (bg-white, bg-white/80, ...).
const withAlpha = (cls) => [`.${esc(cls)}`, `[class*="${cls}/"]`];
const hover = (cls) => [`.${esc(`hover:${cls}`)}:hover`];
const rules = [];
const add = (selectors, body, suffix = "") => rules.push(`  ${SCOPE}:is(${selectors.join(", ")})${suffix} { ${body} }`);

// Neutral surfaces
add([...withAlpha("bg-white")], `background-color: ${SURFACE};`);
add(["slate-50", "gray-50", "zinc-50", "neutral-50"].flatMap((c) => withAlpha(`bg-${c}`)), `background-color: ${SUBTLE};`);
add(["slate-100", "gray-100", "zinc-100", "neutral-100"].flatMap((c) => withAlpha(`bg-${c}`)), `background-color: ${MUTED};`);
add(["slate-200", "gray-200", "slate-300", "gray-300"].flatMap((c) => withAlpha(`bg-${c}`)), `background-color: ${STRONG};`);
add(["bg-white", "bg-slate-50", "bg-slate-100", "bg-gray-50", "bg-gray-100", "bg-slate-200"].flatMap(hover), `background-color: ${STRONG};`);

// Neutral text
add(["slate-950", "slate-900", "slate-800", "gray-900", "gray-800", "black", "zinc-900", "neutral-900"].flatMap((c) => withAlpha(`text-${c}`)), `color: ${TEXT.strong};`);
add(["slate-700", "gray-700"].flatMap((c) => withAlpha(`text-${c}`)), `color: ${TEXT.body};`);
add(["slate-600", "gray-600"].flatMap((c) => withAlpha(`text-${c}`)), `color: ${TEXT.soft};`);
add(["slate-500", "gray-500"].flatMap((c) => withAlpha(`text-${c}`)), `color: ${TEXT.faint};`);
add(["text-slate-900", "text-slate-800", "text-gray-900"].flatMap(hover), `color: #ffffff;`);

// Neutral borders, dividers and rings
add(["slate-50", "slate-100", "slate-200", "slate-300", "gray-100", "gray-200", "gray-300", "white"].flatMap((c) => withAlpha(`border-${c}`)), `border-color: ${BORDER};`);
add(["divide-slate-100", "divide-slate-200", "divide-gray-100", "divide-gray-200"].map((c) => `.${c}`), `border-color: ${BORDER};`, " > *");
add(["ring-slate-100", "ring-slate-200", "ring-gray-200", "ring-white"].flatMap(withAlpha), `--tw-ring-color: ${BORDER};`);

// Light gradient stops (from-white, via-slate-50, to-blue-50/50, ...)
for (const [pos, prop] of [["from", "--tw-gradient-from"], ["via", "--tw-gradient-via"], ["to", "--tw-gradient-to"]]) {
  add(withAlpha(`${pos}-white`), `${prop}: ${SURFACE};`);
  add(["slate-50", "gray-50", "slate-100"].flatMap((c) => withAlpha(`${pos}-${c}`)), `${prop}: ${SUBTLE};`);
  for (const [hue, [rgb]] of Object.entries(HUES)) {
    add([`${pos}-${hue}-50`, `${pos}-${hue}-100`].flatMap(withAlpha), `${prop}: rgba(${rgb}, 0.10);`);
  }
}

// Tinted badges, alerts and cards
for (const [hue, [rgb, c200, c300, c400]] of Object.entries(HUES)) {
  add(withAlpha(`bg-${hue}-50`), `background-color: rgba(${rgb}, 0.10);`);
  add(withAlpha(`bg-${hue}-100`), `background-color: rgba(${rgb}, 0.16);`);
  add(withAlpha(`bg-${hue}-200`), `background-color: rgba(${rgb}, 0.24);`);
  add([`bg-${hue}-50`, `bg-${hue}-100`].flatMap(hover), `background-color: rgba(${rgb}, 0.20);`);
  add([`text-${hue}-950`, `text-${hue}-900`, `text-${hue}-800`].flatMap(withAlpha), `color: ${c200};`);
  add(withAlpha(`text-${hue}-700`), `color: ${c300};`);
  add(withAlpha(`text-${hue}-600`), `color: ${c400};`);
  add([`border-${hue}-100`, `border-${hue}-200`, `border-${hue}-300`].flatMap(withAlpha), `border-color: rgba(${rgb}, 0.30);`);
}

const css = `/* GENERATED by scripts/build-legacy-dark-css.mjs: edit the script, not this file. */
/* Dark mode for pages styled with light-only Tailwind classes. See the script for details. */
@media screen {
  html.dark [data-legacy-dark] {
    background: ${PAGE};
    color: ${TEXT.body};
    color-scheme: dark;
  }
  html.dark [data-legacy-dark] ::placeholder { color: #64748b; }
${rules.join("\n")}
}
`;
writeFileSync(OUT, css);
console.log(`wrote ${OUT} (${rules.length} rules, ${css.length} bytes)`);
