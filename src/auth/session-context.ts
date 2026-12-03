import { createContext, useContext } from "react";
import type { AdminAccountRequest } from "../api/types";
import type { ApiError } from "../api/errors";
import type { Permission, SessionUser } from "./roles";

/**
 * Session state seen by route guards and the shell.
 *
 * - "checking": resolving the viewer with GET /api/admin/me (and one refresh if needed).
 * - "signed-out": no valid session. `reason: "expired"` when a session ended while in use.
 * - "unavailable": the server could not be reached to check; nothing is assumed either way.
 * - "signed-in": the user and permissions the backend returned. The backend still authorizes
 *   every request; these values only decide what the interface shows.
 */
export type SessionState =
  | { status: "checking" }
  | { status: "signed-out"; reason?: "expired" | "signed-out" }
  | { status: "unavailable"; error: ApiError }
  | { status: "signed-in"; user: SessionUser; permissions: Permission[] };

export interface SessionActions {
  /** Resolves with the signed-in user; rejects with ApiError. */
  signIn: (email: string, password: string) => Promise<SessionUser>;
  /** Creates a new administrator account and signs in; rejects with ApiError. */
  register: (body: AdminAccountRequest) => Promise<SessionUser>;
  /** Revokes the session server side (best effort) and clears it locally. */
  signOut: () => Promise<void>;
  /** Re-checks the session (after "unavailable"). */
  retry: () => void;
}

export const SessionContext = createContext<SessionState>({ status: "checking" });
export const SessionActionsContext = createContext<SessionActions | null>(null);

export function useSession(): SessionState {
  return useContext(SessionContext);
}

export function useSessionActions(): SessionActions {
  const ctx = useContext(SessionActionsContext);
  if (!ctx) throw new Error("useSessionActions must be used inside <SessionProvider>");
  return ctx;
}

/** True when the signed-in user's backend permissions include `p`. */
export function useCan(): (p: Permission) => boolean {
  const s = useSession();
  return (p) => s.status === "signed-in" && s.permissions.includes(p);
}

/** The signed-in user. Only call inside a ProtectedRoute. */
export function useCurrentUser(): SessionUser {
  const s = useSession();
  if (s.status !== "signed-in") throw new Error("useCurrentUser outside a signed-in area");
  return s.user;
}
