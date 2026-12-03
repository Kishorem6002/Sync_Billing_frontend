import { userMessage, type ApiError } from "../../api/errors";
import type { AdminAccountRequest } from "../../api/types";

/** Shared validation and error mapping for the administrator form (login page and Users page). */
export type AdminAccountErrors = Partial<Record<keyof AdminAccountRequest, string>>;
export const EMPTY_ADMIN_ACCOUNT: AdminAccountRequest = { name: "", email: "", password: "" };

/** Mirrors the backend policy (adminAccountSchema); the server validates again. */
export function validateAdminAccount(f: AdminAccountRequest): AdminAccountErrors {
  const e: AdminAccountErrors = {};
  if (!f.name.trim()) e.name = "Enter the administrator's name.";
  else if (f.name.trim().length > 100) e.name = "100 characters at most.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) || f.email.trim().length > 254) e.email = "Enter an email address like name@example.com.";
  if (f.password.length < 8 || f.password.length > 256) e.password = "8 to 256 characters.";
  return e;
}

export const trimAdminAccount = (f: AdminAccountRequest): AdminAccountRequest => ({ name: f.name.trim(), email: f.email.trim(), password: f.password });

/** Field errors from a 422, plus one sentence for the alert. Never echoes the password. */
export function adminCreateError(e: ApiError): { message: string; fields: AdminAccountErrors } {
  const fe = e.fieldErrors;
  const fields: AdminAccountErrors = { name: fe.name, email: fe.email, password: fe.password ? "8 to 256 characters." : undefined };
  switch (e.code) {
    case "CONFLICT":
      return { message: "An account with this email already exists.", fields: { email: "Already in use." } };
    case "VALIDATION_FAILED":
      return { message: "Check the highlighted fields.", fields };
    case "FORBIDDEN":
      return { message: "Only administrators can add administrators.", fields: {} };
    default:
      return { message: userMessage(e), fields: {} };
  }
}
