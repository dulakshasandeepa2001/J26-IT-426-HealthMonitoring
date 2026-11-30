"use client";

import { useState } from "react";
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

/** Shared site header with its own dark styles (data-theme-native keeps the legacy dark mapping off it). */
export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header data-theme-native className="sticky top-0 z-50 w-full border-b border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex min-w-0 items-center gap-2.5" aria-label="MediTrack home">
          <BrandMark className="h-9 w-9 shrink-0 transition-transform duration-300 group-hover:scale-105" />
          <span className="flex flex-col leading-none">
            <span className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">MediTrack</span>
            <span className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 min-[400px]:block dark:text-slate-400">Clinical intelligence</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-[13px] font-medium text-slate-600 lg:flex dark:text-slate-300" aria-label="Main">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className="transition-colors hover:text-blue-600 dark:hover:text-white">{link.label}</a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="hidden rounded-full px-4 py-2 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 sm:inline-flex dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white">
            Sign in
          </Link>
          <Link href="/register"
            className="group hidden items-center gap-1.5 rounded-full bg-blue-600 px-5 py-2 text-[13px] font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-700 sm:inline-flex">
            Get started <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-menu" aria-label="Toggle menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 lg:hidden dark:text-slate-200 dark:hover:bg-white/10">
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
