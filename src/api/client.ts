import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import { toApiError } from "./errors";

/**
 * The one HTTP client for the admin portal API (docs/FRONTEND_AUTH_API_CONTRACT.md).
 *
 * - Cookies carry the access and refresh tokens (HttpOnly; JavaScript never sees them), so every
 *   request is sent with credentials.
 * - The CSRF token lives in this module's memory only and is sent as X-CSRF-Token on every
 *   state-changing request. It is never written to any storage.
 * - A 401 from any non-auth route triggers one shared POST /auth/refresh (single flight); every
 *   request that failed meanwhile waits for it and is retried once. A second 401, or a failed
 *   refresh, ends the session. There is no other retry, so nothing can loop.
 * - Errors reach callers as ApiError.
 */

/** "" means same origin (production behind one host, or the Vite dev proxy). */
const ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
export const API_BASE = `${ORIGIN}/api/admin`;

const SAFE = new Set(["get", "head", "options"]);

export const http = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 30_000,
  headers: { Accept: "application/json" },
});

let csrfToken: string | null = null;
export const setCsrfToken = (t: string | null) => {
  csrfToken = t;
};

/** Session payload returned by login and refresh. */
export interface SessionPayload {
  user: { id: string; email: string; name: string; role: "ADMIN" | "FINANCE" };
  csrfToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
}

interface SessionListener {
  onRefreshed: (p: SessionPayload) => void;
  onExpired: () => void;
}
let listener: SessionListener | null = null;
export const setSessionListener = (l: SessionListener | null) => {
  listener = l;
};

const AUTH_PATHS = ["/auth/login", "/auth/refresh", "/auth/logout"];
const isAuthPath = (url: string | undefined) => !!url && AUTH_PATHS.some((p) => url.startsWith(p));

let refreshing: Promise<SessionPayload> | null = null;

/** Single-flight refresh: concurrent callers share one request. */
export function refreshSession(): Promise<SessionPayload> {
  refreshing ??= http
    .post<SessionPayload>("/auth/refresh")
    .then((r) => {
      setCsrfToken(r.data.csrfToken);
      listener?.onRefreshed(r.data);
      return r.data;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

http.interceptors.request.use((config) => {
  if (!SAFE.has((config.method ?? "get").toLowerCase()) && csrfToken) config.headers.set("X-CSRF-Token", csrfToken);
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

http.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error) || axios.isCancel(error)) throw error;
  const config = error.config as RetriableConfig | undefined;
  if (error.response?.status !== 401 || !config || isAuthPath(config.url)) throw toApiError(error);
  if (config._retried) {
    listener?.onExpired();
    throw toApiError(error);
  }
  try {
    await refreshSession();
  } catch (refreshError) {
    const e = toApiError(refreshError);
    // Only a rejected refresh token ends the session; a 5xx or network failure leaves it intact.
    if (e.status === 401) listener?.onExpired();
    throw e.status === 401 ? toApiError(error) : e;
  }
  config._retried = true;
  try {
    return await http.request(config);
  } catch (retryError) {
    throw toApiError(retryError);
  }
});

/** Typed helpers. Every failure is an ApiError (or an axios cancel when a signal aborts). */
export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  try {
    return (await http.get<T>(url, config)).data;
  } catch (e) {
    throw axios.isCancel(e) ? e : toApiError(e);
  }
}

export async function send<T>(method: "post" | "put" | "patch" | "delete", url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  try {
    return (await http.request<T>({ method, url, data: body, ...config })).data;
  } catch (e) {
    throw toApiError(e);
  }
}

/**
 * Idempotency key for financially consequential requests (cancel, credit note, reserved
 * invoice). Create one per user intent (per dialog or form session) and reuse it on retries, so
 * a double click or a retry after a lost response never issues twice. Matches the backend
 * pattern /^[A-Za-z0-9_.:-]{8,128}$/.
 */
export function newIdempotencyKey(): string {
  // randomUUID needs a secure context; getRandomValues does not (for example http on a LAN).
  const id =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  return `sbui:${id}`;
}

export const withIdempotency = (key: string): AxiosRequestConfig => ({ headers: { "Idempotency-Key": key } });
