import { Receipt } from "lucide-react";
import type { ReactNode } from "react";
import { Outlet } from "react-router-dom";
import { useRouteDocumentTitle } from "../../app/route-handle";
import { cx } from "../../lib/cx";
import { SkipLink } from "../layout/Layout";
import { AppTile } from "../ui/Tile";
import styles from "./PublicLayout.module.css";

/**
 * Layout for pages outside the application shell (sign in, no access, not found): the official
 * form panel (surface, radius 36px, padding 40px or 24px on phones, shadow-float, 440px)
 * centred on the page canvas, with the Billing tile above.
 */
export function PublicLayout({ children }: { children?: ReactNode }) {
  useRouteDocumentTitle();
  return (
    <div className={styles.page}>
      <SkipLink />
      <main id="main" className={styles.main}>
        <div className={cx(styles.panel, "motion-panel-in")}>
          <div className={styles.brand}>
            <AppTile app="billing" icon={Receipt} />
            <span className={styles.brandName}>Sync Billing</span>
          </div>
          {children ?? <Outlet />}
        </div>
        <p className={styles.footer}>EFIQ Solutions</p>
      </main>
    </div>
  );
}
