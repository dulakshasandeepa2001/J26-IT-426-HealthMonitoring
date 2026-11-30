import type { IssuedPrescription } from "./patientApi";

const PURPLE: [number, number, number] = [109, 40, 217];
const DARK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const LINE: [number, number, number] = [226, 232, 240];

function issuedDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

/** Builds the approved prescription as an A4 PDF and downloads it. */
export async function downloadPrescriptionPdf(item: IssuedPrescription) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const page = { width: doc.internal.pageSize.getWidth(), height: doc.internal.pageSize.getHeight() };
  const margin = 18;
  const width = page.width - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > page.height - 24) { doc.addPage(); y = margin; }
  };
  const text = (value: string, x: number, size: number, color = DARK, style: "normal" | "bold" | "italic" = "normal") => {
    doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); doc.text(value, x, y);
  };

  // Letterhead
  doc.setFillColor(...PURPLE);
  doc.rect(0, 0, page.width, 4, "F");
  y = 18;
  text("MediTrack", margin, 20, PURPLE, "bold");
  const issued = `Issued ${issuedDate(item.issued_at)}`;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  text(issued, page.width - margin - doc.getTextWidth(issued), 9, MUTED);
  y += 7;
  text(item.doctor.name.startsWith("Dr") ? item.doctor.name : `Dr. ${item.doctor.name}`, margin, 11, DARK, "bold");
  y += 5;
  const doctorLine = [item.doctor.qualifications, item.doctor.hospital, item.doctor.registration && `Reg. ${item.doctor.registration}`]
    .filter(Boolean).join("  ·  ");
  if (doctorLine) { text(doctorLine, margin, 9, MUTED); y += 5; }
  y += 3;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.4); doc.line(margin, y, page.width - margin, y);
  y += 8;

  // Patient and diagnosis
  const columns: [string, string][] = [
    ["PATIENT", item.patient.name],
    ["AGE / GENDER", [item.patient.age_years != null ? `${item.patient.age_years} years` : "", item.patient.gender ? item.patient.gender[0].toUpperCase() + item.patient.gender.slice(1) : ""].filter(Boolean).join(" / ") || "Not recorded"],
    ["DIAGNOSIS", item.diagnosis],
  ];
  const columnWidth = width / columns.length;
  columns.forEach(([label], index) => {
    const x = margin + index * columnWidth;
    text(label, x, 7.5, MUTED, "bold");
  });
  y += 5;
  columns.forEach(([, value], index) => {
    const x = margin + index * columnWidth;
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...DARK);
    doc.text(doc.splitTextToSize(value, columnWidth - 4)[0] ?? "", x, y);
  });
  y += 12;

  // Medicines
  text("Rx", margin, 18, PURPLE, "bold");
  y += 7;
  item.medicines.forEach((medicine, index) => {
    const details = [medicine.dosage, medicine.frequency, medicine.duration].filter((value) => value?.trim()).join("  ·  ");
    const instructionLines = medicine.instructions?.trim() ? doc.splitTextToSize(medicine.instructions.trim(), width - 12) : [];
    const blockHeight = 12 + (details ? 5 : 0) + instructionLines.length * 4.5;
    ensureSpace(blockHeight);
    doc.setDrawColor(...LINE); doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, y - 5, width, blockHeight, 2, 2, "FD");
    text(`${index + 1}.  ${medicine.name}`, margin + 4, 11, DARK, "bold");
    y += 5.5;
    if (details) { text(details, margin + 9, 9.5, DARK); y += 5; }
    if (instructionLines.length) {
      doc.setFont("helvetica", "italic"); doc.setFontSize(9); doc.setTextColor(...MUTED);
      doc.text(instructionLines, margin + 9, y);
      y += instructionLines.length * 4.5;
    }
    y += 9.5;
  });

  // Advice
  if (item.advice.trim()) {
    const adviceLines = doc.splitTextToSize(item.advice.trim(), width);
    ensureSpace(10 + adviceLines.length * 4.5);
    y += 2;
    text("ADVICE", margin, 7.5, MUTED, "bold");
    y += 5;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...DARK);
    doc.text(adviceLines, margin, y);
    y += adviceLines.length * 4.5 + 4;
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let number = 1; number <= pages; number += 1) {
    doc.setPage(number);
    doc.setDrawColor(...LINE); doc.line(margin, page.height - 18, page.width - margin, page.height - 18);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text("Approved electronically by the doctor through MediTrack. Take medicines only as directed.", margin, page.height - 12);
    doc.text(`Page ${number} of ${pages}`, page.width - margin - doc.getTextWidth(`Page ${number} of ${pages}`), page.height - 12);
  }

  const day = item.issued_at.slice(0, 10);
  doc.save(`prescription-${day}-${item.diagnosis.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "visit"}.pdf`);
}
