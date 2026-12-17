"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LogIn, Menu, X } from "lucide-react";
import { BrandMark } from "./landing/BrandMark";
import { ThemeToggle } from "./theme/ThemeToggle";

// Absolute anchors so the links also work from /login, /register and other pages.
const LINKS = [
  { id: "platform", label: "Platform" },
  { id: "workflow", label: "How it works" },
  { id: "safety", label: "Safety" },
  { id: "roles", label: "Who it's for" },
  { id: "trust", label: "Trust" },
];

/**
 * Shared site header with its own dark styles (data-theme-native keeps the legacy dark mapping off it).
 * `overlay` (home page): floats transparently over the dark hero, turns into a floating glass pill once
 * the page scrolls, and highlights the section currently on screen.
 */
export default function Navbar({ overlay = false }: { overlay?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");

  useEffect(() => {
    if (!overlay) return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);

  // Highlight the section in the middle band of the screen.
  useEffect(() => {
    if (!overlay) return;
    const sections = LINKS.map(({ id }) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    if (!sections.length) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting);
      if (visible.length) setActive(visible[0].target.id);
      else if (window.scrollY < window.innerHeight * 0.5) setActive("");
    }, { rootMargin: "-45% 0px -50% 0px" });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [overlay]);

  // Light text while the bar sits on the dark hero photo.
  const onHero = overlay && !scrolled && !open;
  const floating = overlay && scrolled;

  const linkClass = (id: string) => {
    const isActive = active === id;
    if (onHero) return `rounded-full px-3.5 py-2 transition ${isActive ? "bg-white/15 text-white" : "text-white/75 hover:bg-white/10 hover:text-white"}`;
    return `rounded-full px-3.5 py-2 transition ${isActive
      ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-200"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"}`;
  };

  return (
    <header data-theme-native
      className={`${overlay ? "fixed inset-x-0" : "sticky"} top-0 z-50 w-full transition-[padding] duration-500 ${floating ? "px-3 pt-3 sm:px-5" : ""} ${
        overlay ? "" : "border-b border-slate-200/70 bg-white/85 shadow-sm shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/80"}`}>
      {/* Soft scrim so the links stay readable over bright parts of the photo */}
      {onHero && <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-slate-950/70 to-transparent" aria-hidden="true" />}

      <div className={`relative mx-auto flex items-center justify-between gap-3 transition-all duration-500 ${
        floating
          ? "h-[60px] max-w-6xl rounded-full border border-slate-200/80 bg-white/80 pl-3 pr-2 shadow-xl shadow-slate-900/10 backdrop-blur-2xl sm:pl-4 dark:border-white/10 dark:bg-slate-900/75 dark:shadow-black/40"
          : "h-16 max-w-7xl px-4 sm:px-6 lg:h-[76px] lg:px-8"}`}>
        <Link href="/" className="group flex min-w-0 items-center gap-2.5" aria-label="MediTrack home">
          <BrandMark className={`shrink-0 transition-all duration-300 group-hover:scale-105 ${floating ? "h-8 w-8" : "h-9 w-9"}`} />
          <span className="flex flex-col leading-none">
            <span className={`text-[17px] font-bold tracking-tight ${onHero ? "text-white" : "text-slate-900 dark:text-white"}`}>MediTrack</span>
            <span className={`mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.16em] min-[400px]:block ${floating ? "sm:hidden" : ""} ${onHero ? "text-blue-100/70" : "text-slate-500 dark:text-slate-400"}`}>Clinical intelligence</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 text-[13px] font-medium lg:flex" aria-label="Main">
          {LINKS.map((link) => (
            <a key={link.id} href={`/#${link.id}`} aria-current={active === link.id ? "true" : undefined} className={linkClass(link.id)}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle className={onHero ? "border-white/20! bg-white/10! text-white! shadow-none! backdrop-blur hover:bg-white/20!" : ""} />
          <Link href="/login" className={`hidden items-center gap-1.5 rounded-full border px-4 py-2 text-[13px] font-semibold transition sm:inline-flex ${
            onHero
              ? "border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/20"
              : "border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"}`}>
            <LogIn className="h-3.5 w-3.5" /> Sign in
          </Link>
          <Link href="/register"
            className="btn-shine group hidden items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2 text-[13px] font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:shadow-blue-600/45 sm:inline-flex">
            Get started <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-menu" aria-label="Toggle menu"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition lg:hidden ${
              onHero ? "text-white hover:bg-white/10" : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"}`}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-menu" className={`relative border border-slate-200 bg-white px-4 py-4 shadow-xl sm:px-6 lg:hidden dark:border-white/10 dark:bg-slate-950 ${
          floating ? "mx-auto mt-2 max-w-6xl rounded-3xl" : "border-x-0 border-b-0"}`}>
          <nav className="flex flex-col gap-1 text-sm font-medium text-slate-700 dark:text-slate-200" aria-label="Mobile">
            {LINKS.map((link) => (
              <a key={link.id} href={`/#${link.id}`} onClick={() => setOpen(false)}
                className={`rounded-xl px-3 py-3 ${active === link.id ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-200" : "hover:bg-slate-50 dark:hover:bg-white/5"}`}>
                {link.label}
              </a>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-white/10">
              <Link href="/login" onClick={() => setOpen(false)} className="rounded-full border border-slate-200 py-3 text-center text-sm font-semibold dark:border-white/15">Sign in</Link>
              <Link href="/register" onClick={() => setOpen(false)} className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 py-3 text-center text-sm font-semibold text-white">Get started</Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
