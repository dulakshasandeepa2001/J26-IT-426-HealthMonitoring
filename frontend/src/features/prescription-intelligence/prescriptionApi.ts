// prescriptionApi.ts
// All API calls for the Prescription Intelligence feature.
// Base URL resolves from the shared api.ts helper.

import { apiRequest } from "@/lib/api";
import type { DemoScenario } from "./analysisData";

export interface RegisteredPatient {
  id: number;
  username: string;
  display_name: string;
  birthday: string | null;
  age_years: number | null;
  dob_status: "valid" | "missing" | "future";
  gender?: "female" | "male" | null;
  /** Pregnancy / breastfeeding is asked only for female patients aged 18 or over. */
  pregnancy_applicable?: boolean;
}

export async function fetchPatients(): Promise<RegisteredPatient[]> {
  return apiRequest("/api/prescription/patients/");
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PatientContext {
  id: number;
  patient: number;
  date_of_birth: string | null;
  age_years: number | null;
  dob_status: "valid" | "missing" | "future";
  weight: string | null;
  weight_unit: string | null;
  allergy_status: string;          // "confirmed" | "unknown" | "none"
  allergies: string[];
  medicine_status: string;         // "confirmed" | "unknown" | "none"
  current_medicines: string[];
  provenance: Record<string, unknown> & {
    last_reviewed_consultation?: string;
    last_reviewed_by?: number;
    last_reviewed_at?: string;
  };
  updated_at: string;
  updated_by: number;
}

export type ContextStatus = "confirmed" | "none" | "unknown";

export interface PatientContextReview {
  allergy_status: ContextStatus;
  allergies: string[];
  medicine_status: ContextStatus;
  current_medicines: string[];
  reviewed: boolean;
  expected_updated_at: string | null;
  /** Measured at this visit. Required by the server for patients under 18; omitted keeps the saved value. */
  weight_kg?: number | null;
  /** Confirmed with the patient at this visit; omitted keeps the saved values. */
  conditions?: Record<ClinicalConditionCode, ClinicalConditionValue>;
  history_details?: HistoryDetails;
  medicine_plans?: CurrentMedicinePlan[];
}

export interface CurrentMedicinePlan { recorded_text: string; action: "undecided" | "continue" | "change" | "stop"; note: string }
export interface CurrentMedicinePlanRecord {
  version: string; details: CurrentMedicinePlan[]; consultation_id: string;
  reviewed_by: number; reviewed_at: string; status: "proposed_only"; changes_active_history: false;
}

export interface AllergyIdentity { recorded_text: string; identity: string; reaction: string; reaction_date: string | null; clarification_note: string }
export interface MedicineIdentity { recorded_text: string; catalogue_id: string; expected_identity_hash: string; schedule: string; clarification_note: string }
export interface HistoryDetails { allergies: AllergyIdentity[]; medicines: MedicineIdentity[] }
export interface HistoryIdentityRecord { version: string; details: HistoryDetails; reviewed_by: number; reviewed_at: string; consultation_id: string }
export interface HistoryIdentityOptions {
  version: string; allergens: string[];
  products: { id: string; name: string; strength: string; form: string; route: string; identity_hash: string; aliases: string[] }[];
}
export function fetchHistoryIdentityOptions(visit: string): Promise<HistoryIdentityOptions> {
  return apiRequest(`/api/prescription/consultations/${visit}/history-identities/`);
}

export async function savePatientContext(
  consultationId: string, data: PatientContextReview
): Promise<PatientContext> {
  return apiRequest(`/api/prescription/consultations/${consultationId}/patient-context/`, {
    method: "POST", body: JSON.stringify(data),
  });
}

export interface DiagnosisConfirmation {
  id: number;
  consultation: string;            // UUID
  doctor: number;
  condition_code: string;
  condition_label: string;
  analysis_reference: string | null;
  confirmed_at: string;
}

export interface Consultation {
  id: string;                      // UUID
  started_at: string;
  reason: string;
  is_demo: boolean;
  created_at: string;
  doctor: number;
  patient: number;
  patient_name: string;
  assigned_by: number | null;
}

export interface ConsultationAnalysis {
  id: number;
  consultation: string;
  imported_by: number;
  analysis_reference: string;
  payload: Record<string, unknown>;
  imported_at: string;
  /** Safety conditions heard in the voice transcript: proposals for Step 2, never confirmed values. */
  reported_conditions?: Partial<Record<ClinicalConditionCode, { value: "yes" | "no"; evidence: string }>>;
  /** Weight said in the consultation, proposed in Step 1. */
  reported_weight?: { kg: number; evidence: string } | null;
}

export const CLINICAL_CONDITIONS = [
  { code: "asthma_copd", label: "Asthma / COPD", why: "Some medicines (e.g. ibuprofen, zanamivir) can trigger bronchospasm." },
  { code: "pregnancy", label: "Pregnancy / breastfeeding", why: "Several medicines are avoided or need a different choice." },
  { code: "kidney_disease", label: "Kidney disease", why: "Some medicines need dose changes or must be avoided (e.g. NSAIDs, antivirals)." },
  { code: "liver_disease", label: "Liver disease", why: "Paracetamol and others need a lower maximum dose or must be avoided." },
] as const;
export type ClinicalConditionCode = typeof CLINICAL_CONDITIONS[number]["code"];
export type ClinicalConditionValue = "yes" | "no" | "unknown";
export interface ClinicalConditionsRecord {
  version: string; values: Record<ClinicalConditionCode, ClinicalConditionValue>;
  consultation_id: string; reviewed_by: number; reviewed_at: string;
}

export interface ContextRevision {
  id: number;
  consultation: string;
  context: number;
  doctor: number;
  snapshot: Record<string, unknown>;
  changed_fields: string[];
  recorded_at: string;
}

// ─── Patient Context ──────────────────────────────────────────────────────────

export async function fetchPatientContexts(): Promise<PatientContext[]> {
  return apiRequest("/api/prescription/patient-contexts/");
}

export async function fetchPatientContextByPatient(patientId: number): Promise<PatientContext | null> {
  const all: PatientContext[] = await apiRequest(`/api/prescription/patient-contexts/?patient=${patientId}`);
  return all.length > 0 ? all[0] : null;
}

// ─── Consultations ────────────────────────────────────────────────────────────

export async function fetchConsultations(): Promise<Consultation[]> {
  return apiRequest("/api/prescription/consultations/");
}

export async function fetchConsultationById(id: string): Promise<Consultation> {
  return apiRequest(`/api/prescription/consultations/${id}/`);
}

export async function createConsultation(
  data: { patient: number; reason: string }
): Promise<Consultation> {
  return apiRequest("/api/prescription/consultations/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export interface AppointmentHandoff {
  consultation: Consultation;
  created: boolean;
  analysis_status: "saved" | "already_saved" | "unusable" | "not_provided";
}

/** Open (or reuse) the visit for a live-queue appointment and save its voice analysis. */
// ─── Prescriptions sent to the patient portal ──────────────────────────────────
export interface IssuedMedicine { name: string; dosage: string; frequency: string; duration: string; instructions: string }
export interface IssuedPrescription {
  id: string;
  consultation: string;
  status: "issued" | "withdrawn";
  issued_at: string;
  diagnosis: string;
  medicines: IssuedMedicine[];
  advice: string;
  doctor: { name: string; qualifications: string; hospital: string; registration: string };
  patient: { name: string; age_years: number | null; gender: string };
}

/** Prescriptions sent to the doctor's own patients (by any doctor): their medication history. */
export async function fetchIssuedPrescriptions(): Promise<(IssuedPrescription & { patient_id: number })[]> {
  return apiRequest("/api/prescription/issued-prescriptions/");
}

/** Approve the prescription and send it to the patient (re-approving replaces it). */
export async function issuePrescription(consultationId: string, data: { medicines: IssuedMedicine[]; advice: string }): Promise<IssuedPrescription> {
  return apiRequest(`/api/prescription/consultations/${consultationId}/issue/`, { method: "POST", body: JSON.stringify(data) });
}

/** Take a sent prescription back from the patient (before revising or rejecting it). */
export async function withdrawPrescription(consultationId: string): Promise<void> {
  await apiRequest(`/api/prescription/consultations/${consultationId}/issue/`, { method: "DELETE" });
}

export async function openConsultationFromAppointment(data: {
  appointment_id: number;
  analysis?: unknown;
  selected_condition?: unknown;
  language?: string;
  /** Open a fresh visit instead of continuing earlier progress for this appointment. */
  start_new?: boolean;
}): Promise<AppointmentHandoff> {
  return apiRequest("/api/prescription/consultations/from-appointment/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ─── Diagnoses ────────────────────────────────────────────────────────────────

export async function fetchDiagnoses(consultationId?: string): Promise<DiagnosisConfirmation[]> {
  const query = consultationId ? `?consultation=${consultationId}` : "";
  return apiRequest(`/api/prescription/diagnoses/${query}`);
}

export async function createDiagnosis(
  data: Omit<DiagnosisConfirmation, "id" | "confirmed_at">
): Promise<DiagnosisConfirmation> {
  return apiRequest("/api/prescription/diagnoses/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ─── Analyses ────────────────────────────────────────────────────────────────

export async function fetchAnalyses(consultationId?: string): Promise<ConsultationAnalysis[]> {
  const query = consultationId ? `?consultation=${consultationId}` : "";
  return apiRequest(`/api/prescription/analyses/${query}`);
}

export async function loadDemoAnalysis(consultationId: string, scenario: DemoScenario): Promise<ConsultationAnalysis> {
  return apiRequest(`/api/prescription/consultations/${consultationId}/demo-analysis/`, {
    method: "POST", body: JSON.stringify({ scenario }),
  });
}

// ─── Revisions ────────────────────────────────────────────────────────────────

export async function fetchRevisions(consultationId?: string): Promise<ContextRevision[]> {
  const query = consultationId ? `?consultation=${consultationId}` : "";
  return apiRequest(`/api/prescription/revisions/${query}`);
}

