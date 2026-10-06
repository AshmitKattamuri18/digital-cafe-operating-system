import * as React from "react";
import { useToast } from "../components/ui/Toast";

/* Mock owner session, mirroring the kitchen auth pattern. Real auth
   replaces login()/logout() without touching pages. */

export interface OwnerStaff {
  name: string;
  email: string;
  loginAt: string;
}

const STAFF = { name: "Asha Rao", email: "owner@digitalcafe.local", password: "Owner@123" };
const KEY = "brewbean:owner-staff/v1";

interface OwnerContextValue {
  staff: OwnerStaff | null;
  login: (email: string, password: string) => boolean;
  logout: () => void;
}

const OwnerContext = React.createContext<OwnerContextValue | null>(null);

export function useOwner(): OwnerContextValue {
  const ctx = React.useContext(OwnerContext);
  if (!ctx) throw new Error("useOwner must be used inside OwnerProvider");
  return ctx;
}

function readStaff(): OwnerStaff | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as OwnerStaff) : null;
  } catch {
    return null;
  }
}

export function OwnerProvider({ children }: { children: React.ReactNode }) {
  const [staff, setStaff] = React.useState<OwnerStaff | null>(readStaff);
  const { notify } = useToast();

  React.useEffect(() => {
    try {
      if (staff) window.sessionStorage.setItem(KEY, JSON.stringify(staff));
      else window.sessionStorage.removeItem(KEY);
    } catch {
      // ignore — session still works in memory
    }
  }, [staff]);

  const value = React.useMemo<OwnerContextValue>(
    () => ({
      staff,
      login: (email, password) => {
        const ok = email.trim().toLowerCase() === STAFF.email && password === STAFF.password;
        if (!ok) return false;
        setStaff({ name: STAFF.name, email: STAFF.email, loginAt: new Date().toISOString() });
        notify("success", "Welcome back, Asha", "Café overview is live.");
        return true;
      },
      logout: () => {
        setStaff(null);
        notify("info", "Signed out", "Owner session ended.");
      },
    }),
    [staff, notify],
  );

  return <OwnerContext.Provider value={value}>{children}</OwnerContext.Provider>;
}
