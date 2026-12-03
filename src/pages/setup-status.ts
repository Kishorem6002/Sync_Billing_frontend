import { useCallback, useEffect, useState } from "react";
import { authApi } from "../api/endpoints";

/**
 * GET /auth/setup-status result. "unknown" (network or server failure) is never treated as
 * "no administrator exists": the panel then requires an administrator sign-in, like "closed".
 */
export type SetupProbe = { state: "checking" } | { state: "open" } | { state: "closed" } | { state: "unknown" };

export function useSetupStatus() {
  const [probe, setProbe] = useState<SetupProbe>({ state: "checking" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    authApi.setupStatus({ signal: ctl.signal }).then(
      (r) => setProbe({ state: r.needsSetup === true ? "open" : "closed" }),
      () => {
        if (!ctl.signal.aborted) setProbe({ state: "unknown" });
      },
    );
    return () => ctl.abort();
  }, [attempt]);
  const retry = useCallback(() => {
    setProbe({ state: "checking" });
    setAttempt((n) => n + 1);
  }, []);
  return { probe, retry };
}
