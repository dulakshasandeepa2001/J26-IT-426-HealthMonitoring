"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { BrandMark } from "./landing/BrandMark";
import { ThemeToggle } from "./theme/ThemeToggle";

// Absolute anchors so the links also work from /login, /register and other pages.
const LINKS = [
  { href: "/#platform", label: "Platform" },
  { href: "/#workflow", label: "How it works" },
  { href: "/#safety", label: "Safety" },
  { href: "/#roles", label: "Who it's for" },
  { href: "/#trust", label: "Trust" },
];

/**
 * Shared site header with its own dark styles (data-theme-native keeps the legacy dark mapping off it).
 * `overlay`: floats transparently over a dark full-bleed hero, then turns solid once the page scrolls.
 */
export default function Navbar({ overlay = false }: { overlay?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!overlay) return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);

  // Light text while the bar sits on the dark hero photo.
  const onHero = overlay && !scrolled && !open;

  return (
    <header data-theme-native
      className={`${overlay ? "fixed" : "sticky"} top-0 z-50 w-full transition-[background-color,border-color,box-shadow] duration-500 ${
        onHero
          ? "border-b border-transparent bg-transparent"
          : "border-b border-slate-200/70 bg-white/85 shadow-sm shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/80"
      }`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-[72px] lg:px-8">
        <Link href="/" className="group flex min-w-0 items-center gap-2.5" aria-label="MediTrack home">
          <BrandMark className="h-9 w-9 shrink-0 transition-transform duration-300 group-hover:scale-105" />
          <span className="flex flex-col leading-none">
            <span className={`text-[17px] font-bold tracking-tight ${onHero ? "text-white" : "text-slate-900 dark:text-white"}`}>MediTrack</span>
            <span className={`mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.16em] min-[400px]:block ${onHero ? "text-blue-100/70" : "text-slate-500 dark:text-slate-400"}`}>Clinical intelligence</span>
          </span>
        </Link>

        <nav className={`hidden items-center gap-7 text-[13px] font-medium lg:flex ${onHero ? "text-white/80" : "text-slate-600 dark:text-slate-300"}`} aria-label="Main">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href}
              className={`relative transition-colors after:absolute after:-bottom-1.5 after:left-0 after:h-px after:w-0 after:bg-current after:transition-all hover:after:w-full ${onHero ? "hover:text-white" : "hover:text-blue-600 dark:hover:text-white"}`}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle className={onHero ? "border-white/20! bg-white/10! text-white! shadow-none! backdrop-blur hover:bg-white/20!" : ""} />
          <Link href="/login" className={`hidden rounded-full px-4 py-2 text-[13px] font-semibold transition sm:inline-flex ${
            onHero ? "text-white hover:bg-white/10" : "text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"}`}>
            Sign in
          </Link>
          <Link href="/register"
            className="group hidden items-center gap-1.5 rounded-full bg-blue-600 px-5 py-2 text-[13px] font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500 sm:inline-flex">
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
        <div id="mobile-menu" className="border-t border-slate-200 bg-white px-4 py-4 shadow-xl sm:px-6 lg:hidden dark:border-white/10 dark:bg-slate-950">
          <nav className="flex flex-col gap-1 text-sm font-medium text-slate-700 dark:text-slate-200" aria-label="Mobile">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-3 hover:bg-slate-50 dark:hover:bg-white/5">{link.label}</a>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-white/10">
              <Link href="/login" onClick={() => setOpen(false)} className="rounded-full border border-slate-200 py-3 text-center text-sm font-semibold dark:border-white/15">Sign in</Link>
              <Link href="/register" onClick={() => setOpen(false)} className="rounded-full bg-blue-600 py-3 text-center text-sm font-semibold text-white">Get started</Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
