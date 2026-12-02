import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { AREAS, type AreaId } from "../../app/navigation";
import { useBreadcrumbs, useRouteDocumentTitle } from "../../app/route-handle";
import { minWidth } from "../../lib/breakpoints";
import { SkipLink } from "../layout/Layout";
import { IconButton } from "../ui/Button";
import { ApplicationHeader } from "./ApplicationHeader";
import styles from "./AppShell.module.css";
import { MobileNavigation } from "./MobileNavigation";
import { CollapsedTooltip, ProductMark, SidebarNavigation } from "./SidebarNavigation";
import { useCollapsedTooltip } from "./use-collapsed-tooltip";

const SIDEBAR_STORAGE_KEY = "sb.sidebar.collapsed";

function readStoredSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function writeStoredSidebarCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "true" : "false");
  } catch {
    // Storage can be blocked; the preference still holds for the active session.
  }
}

/**
 * Authenticated application shell: collapsible desktop sidebar (240px expanded / 72px collapsed)
 * from 900px (a slide-in sheet below), sticky header with breadcrumbs, theme and account menus,
 * and the routed page in <main>.
 */
export function AppShell({ areaId }: { areaId: AreaId }) {
  const area = AREAS[areaId];
  const crumbs = useBreadcrumbs();
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readStoredSidebarCollapsed);
  const navId = useId();
  const lastPath = useRef(pathname);
  const { tip, bindTooltip, hideTooltip } = useCollapsedTooltip(sidebarCollapsed);
  useRouteDocumentTitle();

  const toggleSidebar = useCallback(() => {
    hideTooltip();
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeStoredSidebarCollapsed(next);
      return next;
    });
  }, [hideTooltip]);

  // The sheet is for narrow screens only: close it if the window grows past 900px.
  useEffect(() => {
    if (!navOpen) return;
    const mq = window.matchMedia(minWidth("lg"));
    const onChange = () => mq.matches && setNavOpen(false);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [navOpen]);

  // After client-side navigation, move focus to the new page's heading so keyboard and screen
  // reader users start at the content. Runs after the sheet (if any) has restored its focus.
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    // A task, not an animation frame: frames do not run in background tabs.
    const timer = window.setTimeout(() => {
      const heading = document.querySelector<HTMLElement>("#main h1");
      if (!heading || document.querySelector("dialog[open]")) return;
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  const homeLabel = `Sync Billing ${area.label}, dashboard`;
  const toggleLabel = sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <div className={styles.shell} data-sidebar-collapsed={sidebarCollapsed ? "true" : "false"}>
      <SkipLink />
      <aside className={styles.sidebar} data-collapsed={sidebarCollapsed ? "true" : "false"} aria-label={`${area.label} sidebar`}>
        <div className={styles.sidebarHeader}>
          <Link
            to={area.home}
            className={styles.home}
            aria-label={homeLabel}
            {...bindTooltip(`Sync Billing · ${area.label}`)}
          >
            <ProductMark area={area} collapsed={sidebarCollapsed} />
          </Link>
          <IconButton
            icon={sidebarCollapsed ? PanelLeftOpen : PanelLeftClose}
            size="sm"
            label={toggleLabel}
            title={sidebarCollapsed ? undefined : toggleLabel}
            aria-expanded={!sidebarCollapsed}
            aria-controls={navId}
            className={styles.collapseButton}
            onClick={toggleSidebar}
            {...bindTooltip(toggleLabel)}
          />
        </div>
        <div id={navId} className={styles.sidebarScroll}>
          <SidebarNavigation area={area} collapsed={sidebarCollapsed} />
        </div>
      </aside>
      <div className={styles.column}>
        <ApplicationHeader area={area} crumbs={crumbs} navigationOpen={navOpen} onOpenNavigation={() => setNavOpen(true)} />
        <main id="main" className={styles.main}>
          <Outlet />
        </main>
      </div>
      <MobileNavigation area={area} open={navOpen} onClose={() => setNavOpen(false)} />
      <CollapsedTooltip tip={tip} />
    </div>
  );
}
