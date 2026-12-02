import { isAxiosError } from "axios";

/**
 * Normalised API failure. The backend always answers `{ error: { code, message, details? } }`
 * (backend/src/api/middleware/error.middleware.ts); 500s also carry `requestId`.
 * Network failures and timeouts get the synthetic codes NETWORK and TIMEOUT.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId: string | undefined;

  constructor(status: number, code: string, message: string, details?: unknown, requestId?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }

  /** Field errors from a 422 VALIDATION_FAILED, keyed by dotted path ("customer.email"). */
  get fieldErrors(): Record<string, string> {
    const issues = (this.details as { issues?: { path: string; message: string }[] } | undefined)?.issues;
    const out: Record<string, string> = {};
    for (const i of issues ?? []) if (i.path && !(i.path in out)) out[i.path] = i.message;
    return out;
  }
}

interface ErrorBody {
  error?: { code?: unknown; message?: unknown; details?: unknown; requestId?: unknown };
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (isAxiosError(e)) {
    if (e.code === "ECONNABORTED" || e.code === "ETIMEDOUT") return new ApiError(0, "TIMEOUT", "The server took too long to answer.");
    if (!e.response) return new ApiError(0, "NETWORK", "Sync Billing could not reach the server. Check your connection.");
    const body = (e.response.data ?? {}) as ErrorBody;
    const err = body.error ?? {};
    const code = typeof err.code === "string" ? err.code : `HTTP_${e.response.status}`;
    const message = typeof err.message === "string" ? err.message : e.message;
    const requestId = typeof err.requestId === "string" ? err.requestId : undefined;
    return new ApiError(e.response.status, code, message, err.details, requestId);
  }
  return new ApiError(0, "CLIENT", e instanceof Error ? e.message : "Unexpected error");
}

export const isCancel = (e: unknown) => isAxiosError(e) && e.code === "ERR_CANCELED";

/**
 * One sentence for people, per blueprint section 4. Business errors keep the server's own
 * message (it is written for humans and never leaks internals).
 */
export function userMessage(e: ApiError): string {
  switch (e.code) {
    case "NETWORK":
    case "TIMEOUT":
      return e.message;
    case "UNAUTHENTICATED":
      return "Your session ended. Sign in again.";
    case "FORBIDDEN":
      return "You do not have access to this. Ask an administrator.";
    case "CSRF_INVALID":
      return "This request was blocked as a security precaution. Reload the page and try again.";
    case "RATE_LIMITED":
    case "SERVER_BUSY":
      return "Too many requests. Try again in a minute.";
    case "DEPENDENCY_UNAVAILABLE":
      return "Sync Billing cannot reach a service right now. Your data is safe. Try again shortly.";
    case "INTERNAL":
      return "Something went wrong on the server.";
    case "MALFORMED_REQUEST":
      return "The request could not be read. Reload the page and try again.";
    default:
      return e.status >= 500 ? "Something went wrong on the server." : e.message;
  }
}
