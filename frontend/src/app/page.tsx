import Navbar from "@/components/Navbar";
import Hero from "@/components/landing/Hero";
import {
  CallToAction, Explainability, LandingFooter, Platform, Roles, RolesStrip, Safety, Trust, Workflow,
} from "@/components/landing/Sections";

export default function Home() {
  return (
    <main className="min-h-screen bg-white font-sans text-slate-900 antialiased selection:bg-blue-600 selection:text-white dark:bg-slate-950 dark:text-slate-100">
      <Navbar />
      <Hero />
      <RolesStrip />
      <Platform />
      <Workflow />
      <Safety />
      <Explainability />
      <Roles />
      <Trust />
      <CallToAction />
      <LandingFooter />
    </main>
  );
}
