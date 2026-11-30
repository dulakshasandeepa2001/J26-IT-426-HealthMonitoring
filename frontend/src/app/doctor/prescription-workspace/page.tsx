import PrescriptionWorkspace from "@/features/prescription-intelligence/PrescriptionWorkspace";

export default async function Page({ searchParams }: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { consultation, dx, dxl } = await searchParams;
  // An ambiguous/empty handoff must not silently restore a different visit.
  const requestedConsultation = Array.isArray(consultation) ? "" : consultation;
  // The diagnosis the doctor selected on the dashboard (code + label); kept in the URL so a refresh keeps it.
  const selectedDiagnosis = typeof dx === "string" || typeof dxl === "string"
    ? { code: typeof dx === "string" ? dx : null, label: typeof dxl === "string" ? dxl : null } : undefined;
  return <PrescriptionWorkspace key={requestedConsultation ?? "saved-selection"} requestedConsultation={requestedConsultation} selectedDiagnosis={selectedDiagnosis} />;
}
