"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, ClipboardList, Loader2, Search, Stethoscope, Ticket } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { confirmAction } from "@/components/ui/ConfirmDialog";
import { PatientPageHeader } from "@/features/patient-portal/PatientShell";
import { usePatient } from "@/features/patient-portal/PatientContext";
import { cancelAppointment, fetchMyAppointments, type PatientAppointment } from "@/features/patient-portal/patientApi";

interface Doctor {
  doctor_id: string;
  register_id: string;
  doctor_nicnumber: string;
  doctors_name: string;
  dob: string;
  degrees: string;
  university: string;
  working_hospital: string;
}

interface Task {
  task_id: number;
  task_title: string;
  task_type: string;
  start_time: string;
  end_time: string;
}

/** Today's date (YYYY-MM-DD) in the browser's own time zone. */
function localToday() {
  const today = new Date();
  return new Date(today.getTime() - today.getTimezoneOffset() * 60 * 1000).toISOString().split("T")[0];
}

const STATUS_STYLE: Record<string, string> = {
  serving: "bg-emerald-100 text-emerald-800 border border-emerald-300",
  completed: "bg-slate-200 text-slate-700",
  cancelled: "bg-rose-100 text-rose-700",
};

export default function AppointmentsPage() {
  const { user } = usePatient();
  const username = user?.username ?? "";
  // Only registered doctors from the backend are listed, so patients never book a non-existent doctor.
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorsError, setDoctorsError] = useState("");
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [availabilityDate, setAvailabilityDate] = useState(localToday);
  const [doctorTasks, setDoctorTasks] = useState<Task[]>([]);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [bookingReason, setBookingReason] = useState("");
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [booked, setBooked] = useState<PatientAppointment | null>(null);
  const [appointments, setAppointments] = useState<PatientAppointment[] | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const checkDoctorAvailability = useCallback((doctor: Doctor | null, date: string) => {
    if (!doctor || !date) return;
    setCheckingAvailability(true);
    setAvailabilityError("");
    apiRequest("/get-tasks/", { method: "POST", body: JSON.stringify({ doctor_id: doctor.doctor_id, task_date: date }) })
      .then((data) => setDoctorTasks(data.tasks || []))
      .catch((err: unknown) => {
        setAvailabilityError(err instanceof Error && err.message ? err.message : "Could not retrieve the doctor's schedule.");
        setDoctorTasks([]);
      })
      .finally(() => setCheckingAvailability(false));
  }, []);

  const loadAppointments = useCallback(() => {
    if (!username) return;
    fetchMyAppointments(username).then(setAppointments).catch(() => setAppointments([]));
  }, [username]);

  useEffect(() => {
    apiRequest("/get-doctor/")
      .then((data) => {
        const list: Doctor[] = data.doctors ?? [];
        setDoctors(list);
        if (list[0]) { setSelectedDoctor(list[0]); checkDoctorAvailability(list[0], localToday()); }
      })
      .catch(() => setDoctorsError("Could not load registered doctors. Please check your connection and refresh."))
      .finally(() => setLoadingDoctors(false));
  }, [checkDoctorAvailability]);

  useEffect(() => { loadAppointments(); }, [loadAppointments]);

  async function book() {
    if (!selectedDoctor || !username) return;
    setSubmittingBooking(true);
    setBookingError("");
    try {
      const data = await apiRequest("/api/appointments/book/", {
        method: "POST",
        body: JSON.stringify({
          doctor_id: selectedDoctor.doctor_id,
          doctor_name: selectedDoctor.doctors_name,
          hospital_name: selectedDoctor.working_hospital,
          appointment_date: availabilityDate,
          username, patient_username: username,
          reason: bookingReason || "Routine Medical Checkup",
        }),
      });
      if (data?.appointment) {
        setBookingReason("");
        setBooked(data.appointment);
        loadAppointments();
      }
    } catch (err: unknown) {
      setBookingError(err instanceof Error ? err.message : "Failed to book the appointment token.");
    } finally {
      setSubmittingBooking(false);
    }
  }

  async function cancel(id: number) {
    const ok = await confirmAction({
      title: "Cancel this appointment?",
      message: "Your token will be released and you will leave the queue.",
      confirmLabel: "Cancel appointment",
      cancelLabel: "Keep it",
      kind: "delete",
    });
    if (!ok) return;
    setCancellingId(id);
    try {
      await cancelAppointment(id);
      loadAppointments();
    } catch (err: unknown) {
      window.alert(err instanceof Error ? err.message : "Failed to cancel the appointment.");
    } finally {
      setCancellingId(null);
    }
  }

  const query = searchQuery.toLowerCase();
  const filteredDoctors = doctors.filter((doc) =>
    [doc.doctors_name, doc.degrees, doc.working_hospital].some((value) => (value || "").toLowerCase().includes(query)));

  return (
    <>
      <PatientPageHeader title="Appointments" description="Find a doctor, check their sessions and book a queue token." />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Find a doctor and book */}
        <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-8">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Stethoscope className="h-5 w-5 text-purple-600" /> Book a queue token
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="text" placeholder="Search doctor, hospital, degree…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs text-slate-900 placeholder-slate-400 focus:border-purple-600 focus:outline-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {filteredDoctors.map((doc) => {
              const isSelected = selectedDoctor?.doctor_id === doc.doctor_id;
              return (
                <button type="button" key={doc.doctor_id} onClick={() => { setSelectedDoctor(doc); checkDoctorAvailability(doc, availabilityDate); }}
                  aria-pressed={isSelected}
                  className={`rounded-2xl border p-4 text-left transition-all ${isSelected ? "border-purple-400 bg-purple-50/70 shadow-md shadow-purple-600/10" : "border-slate-200 bg-slate-50/60 hover:border-slate-300"}`}>
                  <div className="mb-2 flex items-start justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600 text-xs font-bold text-white">DR</span>
                    {isSelected && <span className="rounded-full bg-purple-600 px-2 py-0.5 text-[10px] font-bold text-white">Selected</span>}
                  </div>
                  <p className="text-sm font-bold text-slate-900">{doc.doctors_name}</p>
                  <p className="mt-0.5 text-xs font-semibold text-purple-700">{doc.degrees}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{doc.working_hospital}</p>
                </button>
              );
            })}
            {filteredDoctors.length === 0 && (
              <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 md:col-span-2 2xl:col-span-3">
                {loadingDoctors ? "Loading registered doctors…" : doctorsError || (doctors.length === 0 ? "No registered doctors are available yet." : "No doctors match your search.")}
              </p>
            )}
          </div>

          {selectedDoctor && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Calendar className="h-4 w-4 text-purple-600" /> Sessions for {selectedDoctor.doctors_name}
                </p>
                <label className="flex items-center gap-2 text-[11px] font-bold uppercase text-slate-500">
                  Date
                  <input type="date" value={availabilityDate} min={localToday()}
                    onChange={(e) => { setAvailabilityDate(e.target.value); checkDoctorAvailability(selectedDoctor, e.target.value); }}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold normal-case text-slate-900 focus:border-purple-600 focus:outline-none" />
                </label>
              </div>

              {availabilityError && !checkingAvailability && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{availabilityError}</p>
              )}
              {checkingAvailability ? (
                <p className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Checking sessions…</p>
              ) : doctorTasks.length === 0 ? (
                <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> Available on <strong>{availabilityDate}</strong>. Consultation slots are open.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {doctorTasks.map((t) => (
                    <div key={t.task_id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <div><p className="font-bold text-slate-900">{t.task_title}</p><p className="text-[10px] capitalize text-slate-400">{t.task_type}</p></div>
                      <span className="rounded-lg border border-purple-200 bg-purple-50 px-2 py-1 font-mono text-[10px] text-purple-700">{t.start_time.slice(0, 5)} – {t.end_time.slice(0, 5)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input type="text" value={bookingReason} onChange={(e) => setBookingReason(e.target.value)}
                  placeholder="Reason for the visit (e.g. fever and cough)"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-purple-600 focus:outline-none" />
                <button type="button" onClick={book} disabled={submittingBooking}
                  className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-purple-600/25 hover:from-purple-700 hover:to-indigo-700 disabled:opacity-50">
                  <Ticket className="h-4 w-4" /> {submittingBooking ? "Booking…" : "Book token"}
                </button>
              </div>
              {bookingError && <p role="alert" className="text-xs font-semibold text-rose-700">{bookingError}</p>}
            </div>
          )}
        </section>

        {/* My appointments */}
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm xl:col-span-4">
          <h2 className="flex items-center gap-2 border-b border-slate-100 pb-4 text-base font-extrabold text-slate-900">
            <ClipboardList className="h-5 w-5 text-purple-600" /> My appointments
          </h2>
          {appointments === null ? (
            <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
          ) : appointments.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">You have not booked any appointments yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {appointments.map((appt) => (
                <li key={appt.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <span className="rounded-xl bg-purple-600 px-2.5 py-1.5 text-sm font-black text-white">{appt.token_label}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-900">{appt.doctor_name}</p>
                    <p className="truncate text-[11px] text-slate-500">{appt.appointment_date}{appt.reason ? ` · ${appt.reason}` : ""}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_STYLE[appt.status] ?? "bg-purple-100 text-purple-800"}`}>{appt.status}</span>
                    {appt.status === "booked" && (
                      <button type="button" onClick={() => cancel(appt.id)} disabled={cancellingId === appt.id}
                        className="text-[11px] font-bold text-rose-600 hover:underline disabled:opacity-50">
                        {cancellingId === appt.id ? "Cancelling…" : "Cancel"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {booked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="booked-title">
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-100 bg-white p-6 text-center shadow-2xl">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-8 w-8" /></span>
            <div>
              <h3 id="booked-title" className="text-xl font-black text-slate-900">Token booked</h3>
              <p className="mt-1 text-xs text-slate-500">Your appointment is saved.</p>
            </div>
            <dl className="space-y-2 rounded-2xl border border-purple-200 bg-purple-50 p-4 text-left text-xs text-slate-700">
              <div className="flex items-center justify-between"><dt className="font-semibold text-slate-500">Token</dt><dd className="text-2xl font-black text-purple-700">{booked.token_label}</dd></div>
              <div className="flex justify-between"><dt className="font-semibold text-slate-500">Doctor</dt><dd className="font-bold">{booked.doctor_name}</dd></div>
              <div className="flex justify-between"><dt className="font-semibold text-slate-500">Hospital</dt><dd>{booked.hospital_name}</dd></div>
              <div className="flex justify-between"><dt className="font-semibold text-slate-500">Date</dt><dd>{booked.appointment_date}</dd></div>
            </dl>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setBooked(null)} className="rounded-2xl border border-slate-200 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50">Close</button>
              <Link href="/patient/dashboard" className="rounded-2xl bg-purple-600 py-3 text-xs font-extrabold text-white hover:bg-purple-700">See live queue</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
