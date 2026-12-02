import type React from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { AppShell } from "../components/shell/AppShell";
import { PublicLayout } from "../components/shell/PublicLayout";
import { NotFoundPage, RouteErrorPage, UnauthorizedPage } from "../pages/StatusPages";
import { LoginPage } from "../pages/LoginPage";
import { DashboardPage } from "../pages/dashboard/DashboardPage";
import { InvoiceListPage } from "../pages/invoices/InvoiceListPage";
import { RevenuePage } from "../pages/revenue/RevenuePage";
import { InvoiceDetailPage } from "../pages/invoices/InvoiceDetailPage";
import { SeriesListPage, SeriesRegisterPage } from "../pages/numbering/SeriesPages";
import { ReservationsPage } from "../pages/numbering/ReservationsPage";
import { IssueInvoicePage } from "../pages/numbering/IssueInvoicePage";
import { ProductsPage, SuppliersPage } from "../pages/catalogue/CataloguePages";
import { InvoiceTemplatesPage } from "../pages/templates/InvoiceTemplatesPage";
import { IntegrationDetailPage, IntegrationsPage } from "../pages/integrations/IntegrationPages";
import { AuditLogPage, OperationsPage } from "../pages/operations/OperationsPages";
import { UsersPage } from "../pages/users/UsersPage";
import { AREAS, type AreaId } from "./navigation";
import { ProtectedRoute } from "./ProtectedRoute";
import type { RouteHandle } from "./route-handle";

/**
 * Route table. Areas are guarded by ProtectedRoute (role) and the sidebar hides items the role
 * lacks permission for; the backend authorizes every API call independently.
 */

const real = (path: string, title: string, element: React.ReactNode): RouteObject => ({ path, handle: { title, crumb: title } satisfies RouteHandle, element });

const areaRoute = (id: AreaId, pages: RouteObject[]): RouteObject => {
  const area = AREAS[id];
  return {
    path: `/${id}`,
    handle: { crumb: area.label, crumbTo: area.home } satisfies RouteHandle,
    element: (
      <ProtectedRoute role={area.role}>
        <AppShell areaId={id} />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to={area.home} replace /> },
      ...pages,
      {
        path: "*",
        handle: { title: "Page not found", crumb: "Page not found" } satisfies RouteHandle,
        element: <NotFoundPage inShell homeTo={area.home} homeLabel="Back to dashboard" />,
      },
    ],
  };
};

const adminRoutes = areaRoute("admin", [
  real("dashboard", "Dashboard", <DashboardPage />),
  real("invoices", "Invoices", <InvoiceListPage />),
  { path: "invoices/:id", handle: { title: "Invoice", crumb: "Invoice" } satisfies RouteHandle, element: <InvoiceDetailPage /> },
  real("revenue", "Revenue", <RevenuePage />),
  real("series", "Invoice series", <SeriesListPage />),
  { path: "series/:id", handle: { title: "Register", crumb: "Register" } satisfies RouteHandle, element: <SeriesRegisterPage /> },
  real("reservations", "Reservations", <ReservationsPage />),
  { path: "reservations/:id/issue", handle: { title: "Issue invoice", crumb: "Issue invoice" } satisfies RouteHandle, element: <IssueInvoicePage /> },
  real("products", "Products and GST", <ProductsPage />),
  real("suppliers", "Suppliers", <SuppliersPage />),
  real("invoice-template", "Invoice templates", <InvoiceTemplatesPage />),
  real("integrations", "Connected apps", <IntegrationsPage />),
  { path: "integrations/:id", handle: { title: "Connected app", crumb: "App" } satisfies RouteHandle, element: <IntegrationDetailPage /> },
  real("operations", "Events and callbacks", <OperationsPage />),
  real("audit-log", "Audit log", <AuditLogPage />),
  real("users", "Users and roles", <UsersPage />),
]);

/** Finance gets only these pages. Any other /finance path is "Page not found". */
const financeRoutes = areaRoute("finance", [
  real("dashboard", "Dashboard", <DashboardPage />),
  real("invoices", "Invoices", <InvoiceListPage />),
  { path: "invoices/:id", handle: { title: "Invoice", crumb: "Invoice" } satisfies RouteHandle, element: <InvoiceDetailPage /> },
  real("revenue", "Revenue", <RevenuePage />),
]);

/** Development only. `import.meta.env.DEV` is false in production builds, so this route and its chunk are dropped. */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
    {
      path: "/dev/foundations",
      lazy: async () => ({ Component: (await import("../dev/FoundationsPreview")).FoundationsPreview }),
    },
  ]
  : [];

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    // Shown while a lazy route loads on first visit (only the dev preview is lazy). Nothing to show.
    HydrateFallback: () => null,
    children: [
      { path: "/", element: <Navigate to="/login" replace /> },
      // Sign in owns its full-screen split layout; the other public pages keep the centred panel.
      { path: "/login", handle: { title: "Sign in" } satisfies RouteHandle, element: <LoginPage /> },
      {
        element: <PublicLayout />,
        children: [
          { path: "/unauthorized", handle: { title: "No access" } satisfies RouteHandle, element: <UnauthorizedPage /> },
          { path: "*", handle: { title: "Page not found" } satisfies RouteHandle, element: <NotFoundPage homeTo="/login" homeLabel="Go to sign in" /> },
        ],
      },
      adminRoutes,
      financeRoutes,
      ...devRoutes,
    ],
  },
]);
