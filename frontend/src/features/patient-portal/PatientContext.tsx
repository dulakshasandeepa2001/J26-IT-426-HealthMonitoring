"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getSession, type SessionUser } from "@/lib/api";
import { fetchHealthProfile, type HealthProfile } from "./patientApi";

interface PatientState {
  user: SessionUser | null;
  profile: HealthProfile | null;
  /** The profile could not be loaded (the portal still works without it). */
  profileError: string;
  reloadProfile: () => void;
}

const PatientContext = createContext<PatientState>({ user: null, profile: null, profileError: "", reloadProfile: () => {} });

/** The signed-in patient for every /patient page. Anyone else is sent to the login page. */
export function PatientProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<HealthProfile | null>(null);
  const [profileError, setProfileError] = useState("");

  const reloadProfile = useCallback(() => {
    fetchHealthProfile()
      .then((data) => { setProfile(data); setProfileError(""); })
      .catch((err: unknown) => setProfileError(err instanceof Error ? err.message : "Could not load your health details."));
  }, []);

  useEffect(() => {
    let active = true;
    getSession().then(({ user: sessionUser }) => {
      if (!active) return;
      if (!sessionUser || sessionUser.role !== "patient") {
        localStorage.removeItem("meditrack_user");
        router.replace("/login");
        return;
      }
      localStorage.setItem("meditrack_user", JSON.stringify(sessionUser));
      setUser(sessionUser);
      reloadProfile();
    }).catch(() => {
      if (active) router.replace("/login");
    });
    return () => { active = false; };
  }, [router, reloadProfile]);

  return <PatientContext.Provider value={{ user, profile, profileError, reloadProfile }}>{children}</PatientContext.Provider>;
}

export const usePatient = () => useContext(PatientContext);
