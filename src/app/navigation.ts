import {
  Activity,
  Bookmark,
  Building,
  ChartColumn,
  FileBadge,
  FileText,
  LayoutDashboard,
  ListOrdered,
  Package,
  Plug,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useLocation } from "react-router-dom";
import type { AdminRole, Permission } from "../auth/roles";

/**
 * Sidebar configuration per area (blueprint section 3.2 and 3.3, routes from the Stage 2 brief).
 * Each item names the backend permission that its page's read endpoint requires, so the
 * authentication stage can hide anything a role cannot use. Hiding is not authorization.
 */

export interface NavItem {
  label: string;
  /** Absolute path. */
  to: string;
  icon: LucideIcon;
  permission: Permission;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export type AreaId = "admin" | "finance";

export interface Area {
  id: AreaId;
  role: AdminRole;
  /** Shown under the product name in the sidebar and as the first breadcrumb. */
  label: string;
  home: string;
  nav: NavGroup[];
}

const ADMIN_NAV: NavGroup[] = [
  { label: "Overview", items: [{ label: "Dashboard", to: "/admin/dashboard", icon: LayoutDashboard, permission: "session:read" }] },
  {
    label: "Billing",
    items: [
      { label: "Invoices", to: "/admin/invoices", icon: FileText, permission: "invoices:read" },
      { label: "Revenue", to: "/admin/revenue", icon: ChartColumn, permission: "analytics:read" },
    ],
  },
  {
    label: "Numbering",
    items: [
      { label: "Invoice series", to: "/admin/series", icon: ListOrdered, permission: "series:read" },
      { label: "Reservations", to: "/admin/reservations", icon: Bookmark, permission: "series:read" },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { label: "Products and GST", to: "/admin/products", icon: Package, permission: "catalog:read" },
      { label: "Suppliers", to: "/admin/suppliers", icon: Building, permission: "catalog:read" },
      { label: "Invoice template", to: "/admin/invoice-template", icon: FileBadge, permission: "catalog:read" },
    ],
  },
  { label: "Connections", items: [{ label: "Integration", to: "/admin/integrations", icon: Plug, permission: "integrations:read" }] },
  {
    label: "Operations",
    items: [
      { label: "Events and callbacks", to: "/admin/operations", icon: Activity, permission: "operations:read" },
    ],
  },
  { label: "Administration", items: [{ label: "Users and roles", to: "/admin/users", icon: Users, permission: "users:read" }] },
];

/** Finance only ever gets this list: Admin-only items are not hidden from it, they are absent. */
const FINANCE_NAV: NavGroup[] = [
  { label: "Overview", items: [{ label: "Dashboard", to: "/finance/dashboard", icon: LayoutDashboard, permission: "session:read" }] },
  {
    label: "Billing",
    items: [
      { label: "Invoices", to: "/finance/invoices", icon: FileText, permission: "invoices:read" },
      { label: "Revenue", to: "/finance/revenue", icon: ChartColumn, permission: "analytics:read" },
    ],
  },
];

export const AREAS: Record<AreaId, Area> = {
  admin: { id: "admin", role: "ADMIN", label: "Admin", home: "/admin/dashboard", nav: ADMIN_NAV },
  finance: { id: "finance", role: "FINANCE", label: "Finance", home: "/finance/dashboard", nav: FINANCE_NAV },
};

/** The area the current URL belongs to. Pages shared by both areas use it to build links. */
export function useArea(): Area {
  const { pathname } = useLocation();
  return pathname.startsWith("/finance") ? AREAS.finance : AREAS.admin;
}
