/**
 * Portal roles and permissions, mirrored by hand from the backend's single source of truth:
 * backend/src/modules/auth/permissions.ts (ADMIN_ROLES, PERMISSIONS, FINANCE_PERMISSIONS).
 * Keep this file in step with that one. The backend enforces every permission on every route;
 * these values only decide what the interface shows.
 */

export const ADMIN_ROLES = ["ADMIN", "FINANCE"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export type Permission =
  | "session:read"
  | "invoices:read"
  | "documents:download"
  | "analytics:read"
  | "series:read"
  | "catalog:read"
  | "integrations:read"
  | "operations:read"
  | "audit:read"
  | "users:read"
  | "documents:regenerate"
  | "operations:replay"
  | "invoices:cancel"
  | "credit_notes:issue"
  | "reservations:manage"
  | "catalog:manage"
  | "integrations:manage"
  | "users:manage"
  // Development/staging test-invoice purge (the endpoints are not mounted in production).
  | "invoices:purge_test";

/** Signed-in portal user as returned by POST /api/admin/auth/login, /auth/refresh and GET /me (backend AdminPrincipal). */
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
}

/** Where each role lands after sign-in, and where its "back to dashboard" links go. */
export const HOME_PATH: Record<AdminRole, string> = {
  ADMIN: "/admin/dashboard",
  FINANCE: "/finance/dashboard",
};
