import { useEffect } from "react";
import { useMatches } from "react-router-dom";

/** Per-route metadata, set as `handle` in the router. */
export interface RouteHandle {
  /** Document title for the page (the product name is appended). */
  title?: string;
  /** Breadcrumb label. Routes without one add no crumb. */
  crumb?: string;
  /** Where the crumb links when it is not the current page. Defaults to the matched path. */
  crumbTo?: string;
}

export interface Crumb {
  label: string;
  to: string;
}

const handleOf = (m: { handle: unknown }) => (m.handle ?? {}) as RouteHandle;

export function useBreadcrumbs(): Crumb[] {
  return useMatches().flatMap((m) => {
    const h = handleOf(m);
    return h.crumb ? [{ label: h.crumb, to: h.crumbTo ?? m.pathname }] : [];
  });
}

/** Keeps document.title in step with the deepest matched route that names one. */
export function useRouteDocumentTitle(): void {
  const matches = useMatches();
  const title = [...matches].reverse().map(handleOf).find((h) => h.title)?.title;
  useEffect(() => {
    document.title = title ? `${title} · Sync Billing` : "Sync Billing";
  }, [title]);
}
