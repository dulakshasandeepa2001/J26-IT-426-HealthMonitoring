/**
 * Stored-user helper used by the lab report pages.
 * The login page keeps the signed-in user in localStorage under "meditrack_user"
 * (the Django session cookie is the real authentication); these helpers read the
 * same entry so every portal sees one consistent user.
 */

export interface StoredUser {
  id?: number;
  username: string;
  role: string;
  doctorID?: string;
  lab_name?: string;
  license_id?: string;
  lab_address?: string;
  [key: string]: unknown;
}

const STORAGE_KEY = "meditrack_user";

export function getStoredUser(): StoredUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.username) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: StoredUser): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function clearStoredUser(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
