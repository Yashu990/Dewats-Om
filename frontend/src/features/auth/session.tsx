import { PIN_POLICY, hashPin, pinProblem, verifyPin, type Role } from "@dewats/contracts";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Sign-in state (PLAN.md D7): SMS OTP once per phone, then a 4-digit PIN unlocks the app.
 *
 * MOCK MODE: there is no auth API yet (lane B1). When VITE_API_URL is not set, OTP is checked
 * against the seeded demo users with code 123456. The PIN logic is the real one from contracts.
 * Storage is localStorage for now; lane F2 moves it to IndexedDB with the saved API session.
 */
export const MOCK_AUTH = !import.meta.env.VITE_API_URL;

export interface SessionUser {
  id: string;
  name: string;
  phone: string;
  role: Role;
  pinVersion: number;
}

/** Same people as backend/seed/data/demo.ts. */
export const DEMO_USERS: SessionUser[] = [
  { id: "demo-admin", name: "Demo CDD Admin", phone: "+919000000001", role: "cdd_admin", pinVersion: 1 },
  { id: "demo-engineer", name: "Demo CDD Engineer", phone: "+919000000002", role: "cdd_engineer", pinVersion: 1 },
  { id: "demo-operator", name: "Demo Operator", phone: "+919000000003", role: "operator", pinVersion: 1 },
  { id: "demo-supervisor", name: "Demo Supervisor", phone: "+919000000004", role: "supervisor", pinVersion: 1 },
  { id: "demo-block", name: "Demo Block Official", phone: "+919000000005", role: "block_ulb", pinVersion: 1 },
  { id: "demo-district", name: "Demo District Admin", phone: "+919000000006", role: "district_admin", pinVersion: 1 },
  { id: "demo-state", name: "Demo State Admin", phone: "+919000000007", role: "state_admin", pinVersion: 1 },
];

interface Stored {
  user: SessionUser;
  pin: { salt: string; hash: string; version: number } | null;
  failedAttempts: number;
}

const KEY = "dewats.session";
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const load = (): Stored | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as Stored | null; } catch { return null; }
};
const save = (s: Stored | null) => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY));

export type SessionStatus = "signed_out" | "needs_pin" | "locked" | "unlocked";

export class AuthError extends Error {
  constructor(public code: "unknown_phone" | "wrong_code" | "weak_pin" | "wrong_pin" | "locked_out", public detail?: string | number) {
    super(code);
  }
}

interface SessionApi {
  status: SessionStatus;
  user: SessionUser | null;
  requestOtp(phone: string): Promise<void>;
  verifyOtp(phone: string, code: string): Promise<void>;
  setPin(pin: string): Promise<void>;
  unlock(pin: string): Promise<void>;
  signOut(): void;
}

const Ctx = createContext<SessionApi | null>(null);

function statusOf(s: Stored | null, unlocked: boolean): SessionStatus {
  if (!s) return "signed_out";
  if (!s.pin || s.pin.version < s.user.pinVersion) return "needs_pin";
  return unlocked ? "unlocked" : "locked";
}

/** Dev + mock only: `?as=<role>` opens the app as that demo user, to check each role's screens quickly. */
function devSignIn(): Stored | null {
  if (!import.meta.env.DEV || !MOCK_AUTH) return null;
  const role = new URLSearchParams(location.search).get("as");
  const user = DEMO_USERS.find((u) => u.role === role);
  return user ? { user, pin: { salt: "", hash: "", version: user.pinVersion }, failedAttempts: 0 } : null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [dev] = useState(devSignIn);
  const [stored, setStored] = useState<Stored | null>(() => dev ?? load());
  const [unlocked, setUnlocked] = useState(!!dev);

  const update = useCallback((s: Stored | null) => { save(s); setStored(s); }, []);

  const api = useMemo<SessionApi>(() => ({
    status: statusOf(stored, unlocked),
    user: stored?.user ?? null,

    async requestOtp(phone) {
      if (!MOCK_AUTH) throw new Error("Auth API not built yet (lane B1)");
      if (!DEMO_USERS.some((u) => u.phone === phone)) throw new AuthError("unknown_phone");
    },

    async verifyOtp(phone, code) {
      const user = DEMO_USERS.find((u) => u.phone === phone);
      if (!user) throw new AuthError("unknown_phone");
      if (code !== "123456") throw new AuthError("wrong_code");
      // A new OTP sign-in keeps an existing PIN only if it was set for this user's current pinVersion.
      const prev = load();
      const keepPin = prev?.user.id === user.id && prev.pin && prev.pin.version >= user.pinVersion ? prev.pin : null;
      update({ user, pin: keepPin, failedAttempts: 0 });
      setUnlocked(!!keepPin);
    },

    async setPin(pin) {
      const problem = pinProblem(pin);
      if (problem) throw new AuthError("weak_pin", problem);
      const s = load();
      if (!s) throw new AuthError("locked_out");
      const salt = crypto.getRandomValues(new Uint8Array(PIN_POLICY.hash.saltBytes));
      const hash = await hashPin(pin, salt);
      update({ ...s, pin: { salt: b64(salt), hash: b64(hash), version: s.user.pinVersion }, failedAttempts: 0 });
      setUnlocked(true);
    },

    async unlock(pin) {
      const s = load();
      if (!s?.pin) throw new AuthError("locked_out");
      const ok = await verifyPin(pin, unb64(s.pin.salt), unb64(s.pin.hash));
      if (ok) {
        update({ ...s, failedAttempts: 0 });
        setUnlocked(true);
        return;
      }
      const failed = s.failedAttempts + 1;
      if (failed >= PIN_POLICY.maxAttempts) {
        // Discard the saved session; unsent work (outbox, lane F2) is never deleted here.
        update(null);
        throw new AuthError("locked_out");
      }
      update({ ...s, failedAttempts: failed });
      throw new AuthError("wrong_pin", PIN_POLICY.maxAttempts - failed);
    },

    signOut() {
      update(null);
      setUnlocked(false);
    },
  }), [stored, unlocked, update]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside SessionProvider");
  return s;
}
