import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { setSessionListener } from "../api/client";
import { authApi } from "../api/endpoints";
import { toApiError } from "../api/errors";
import { SessionActionsContext, SessionContext, type SessionActions, type SessionState } from "./session-context";

/**
 * Resolves the session from the HttpOnly cookies with GET /me on start (the API client refreshes
 * once if the access token has expired). Tokens never touch JavaScript; the CSRF token and the
 * permission list live in memory only, so a reload simply asks /me again.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "checking" });
  const signedIn = useRef(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    signedIn.current = state.status === "signed-in";
  }, [state]);

  // The API client reports a session that ended while in use (refresh rejected).
  useEffect(() => {
    setSessionListener({
      onRefreshed: (p) =>
        setState((s) => (s.status === "signed-in" && (s.user.role !== p.user.role || s.user.id !== p.user.id) ? { status: "checking" } : s)),
      onExpired: () => setState(signedIn.current ? { status: "signed-out", reason: "expired" } : { status: "signed-out" }),
    });
    return () => setSessionListener(null);
  }, []);

  const resolve = useCallback(async (signal?: AbortSignal) => {
    try {
      const me = await authApi.me({ signal });
      setState({ status: "signed-in", user: me.user, permissions: me.permissions });
      return me.user;
    } catch (e) {
      if (signal?.aborted) return null;
      const err = toApiError(e);
      if (err.status === 401) setState((s) => (s.status === "signed-out" ? s : { status: "signed-out" }));
      else setState({ status: "unavailable", error: err });
      return null;
    }
  }, []);

  useEffect(() => {
    if (state.status !== "checking") return;
    const ctl = new AbortController();
    void resolve(ctl.signal);
    return () => ctl.abort();
    // `attempt` re-runs the check on retry; a role change sets "checking" too.
  }, [state.status, attempt, resolve]);

  const actions = useMemo<SessionActions>(
    () => ({
      async signIn(email, password) {
        await authApi.login(email, password);
        // Permissions come from /me, the backend's own list for the role.
        const user = await resolve();
        if (!user) throw toApiError(new Error("The session could not be confirmed after sign-in."));
        return user;
      },
      async register(body) {
        await authApi.register(body);
        const user = await resolve();
        if (!user) throw toApiError(new Error("The session could not be confirmed after registration."));
        return user;
      },
      async signOut() {
        await authApi.logout();
        setState({ status: "signed-out", reason: "signed-out" });
      },
      retry() {
        setState({ status: "checking" });
        setAttempt((n) => n + 1);
      },
    }),
    [resolve],
  );

  return (
    <SessionActionsContext.Provider value={actions}>
      <SessionContext.Provider value={state}>{children}</SessionContext.Provider>
    </SessionActionsContext.Provider>
  );
}
