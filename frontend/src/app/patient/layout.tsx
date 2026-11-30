import type { ReactNode } from "react";
import PatientShell from "@/features/patient-portal/PatientShell";

export default function PatientLayout({ children }: { children: ReactNode }) {
  return <PatientShell>{children}</PatientShell>;
}
