import { apiRequest } from "@/lib/api";
import type { IssuedPrescription } from "@/features/prescription-intelligence/prescriptionApi";

export type { IssuedPrescription };

/** The signed-in patient's own details, as their doctor last reviewed them. Nothing is invented. */
export interface HealthProfile {
  id: number;
  name: string;
  username: string;
  birthday: string | null;
  age_years: number | null;
  dob_status: "valid" | "missing" | "future";
  gender: "female" | "male" | "";
  phone: string;
  allergy_status: "confirmed" | "none" | "unknown";
  allergies: string[];
  medicine_status: "confirmed" | "none" | "unknown";
  current_medicines: string[];
  conditions: string[];
  weight_kg: number | null;
  reviewed_at: string | null;
}

export function fetchHealthProfile(): Promise<HealthProfile> {
  return apiRequest("/api/prescription/my-health-profile/");
}

export function fetchMyPrescriptions(): Promise<IssuedPrescription[]> {
  return apiRequest("/api/prescription/my-prescriptions/");
}

/** Appointment rows from /api/appointments/book/ and /api/patient/my-appointments/. */
export interface PatientAppointment {
  id: number;
  token_label: string;
  doctor_name: string;
  hospital_name: string;
  appointment_date: string;
  reason?: string;
  status: string;
  estimated_wait_minutes?: number;
}

export interface LiveAppointment {
  id: number;
  my_token: string;
  my_token_number: number;
  doctor_name: string;
  doctor_id: string;
  hospital_name: string;
  appointment_date: string;
  session_start_time: string;
  current_serving_token: string;
  patients_ahead: number;
  estimated_wait_minutes: number;
  status: string;
  estimated_time: string;
}

export async function fetchLiveQueue(username: string): Promise<LiveAppointment | null> {
  const data = await apiRequest(`/api/appointments/my-queue/?username=${encodeURIComponent(username)}`);
  return data?.has_appointment && data.appointment ? data.appointment : null;
}

export async function fetchMyAppointments(username: string): Promise<PatientAppointment[]> {
  const data = await apiRequest(`/api/patient/my-appointments/?username=${encodeURIComponent(username)}`);
  return data?.appointments ?? [];
}

export async function cancelAppointment(appointmentId: number): Promise<void> {
  await apiRequest("/api/appointments/cancel/", { method: "POST", body: JSON.stringify({ appointment_id: appointmentId }) });
}

export const CONDITION_LABELS: Record<string, string> = {
  asthma_copd: "Asthma / COPD",
  pregnancy: "Pregnancy / breastfeeding",
  kidney_disease: "Kidney disease",
  liver_disease: "Liver disease",
};
