import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { ConfirmHost } from "@/components/ui/ConfirmDialog";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MediTrack · AI clinical intelligence for safer care",
  description: "Voice consultation analysis in Sinhala and English, explainable safety-screened prescribing, outbreak awareness and connected patient records in one platform.",
};

// Saved choice ("light" | "dark") wins; otherwise follow the device setting.
const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem("meditrack-theme");var d=p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Browser extensions (e.g. crxlauncher, password managers) add attributes to <html>/<body>
    // before React hydrates; this only silences that mismatch on these two elements.
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body data-themed className="min-h-full flex flex-col" suppressHydrationWarning>
        {/* Runs before the page is interactive (injected into <head>) so a saved dark theme does not flash light. */}
        <Script id="meditrack-theme" strategy="beforeInteractive">{THEME_SCRIPT}</Script>
        {children}
        <ConfirmHost />
      </body>
    </html>
  );
}
