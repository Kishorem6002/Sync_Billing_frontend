import { Receipt } from "lucide-react";
import { useId } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router-dom";
import type { Area } from "../../app/navigation";
import { useCan } from "../../auth/session-context";
import { cx } from "../../lib/cx";
import { AppTile } from "../ui/Tile";
import styles from "./SidebarNavigation.module.css";
import { useCollapsedTooltip, type CollapsedTooltipState } from "./use-collapsed-tooltip";

export function CollapsedTooltip({ tip }: { tip: CollapsedTooltipState | null }) {
  if (!tip || typeof document === "undefined") return null;
  return createPortal(
    <div aria-hidden="true" className={styles.tooltip} style={{ top: tip.top, left: tip.left }}>
      {tip.label}
    </div>,
    document.body,
  );
}

/** Billing tile, product name and the area (Admin or Finance) the viewer is in. */
export function ProductMark({ area, collapsed = false }: { area: Area; collapsed?: boolean }) {
  return (
    <span className={cx(styles.mark, collapsed && styles.markCollapsed)}>
      <AppTile app="billing" icon={Receipt} size="sm" />
      <span className={cx(styles.markText, collapsed && styles.srOnly)}>
        <span className={styles.markName}>Sync Billing</span>{" "}
        <span className={styles.markArea}>{area.label}</span>
      </span>
    </span>
  );
}

export interface SidebarNavigationProps {
  area: Area;
  /** Desktop icon-only collapsed state; mobile sheet always stays expanded (false). */
  collapsed?: boolean;
  /** Called after a link is followed (the mobile sheet closes itself with it). */
  onNavigate?: () => void;
}

/**
 * Grouped page links for one area. Active link: official neutral treatment (ink-100 fill,
 * ink-900 600 text) with aria-current="page"; never brand or Billing blue.
 * Used by the desktop sidebar and the mobile sheet, so both always show the same items.
 */
export function SidebarNavigation({ area, collapsed = false, onNavigate }: SidebarNavigationProps) {
  const baseId = useId();
  const can = useCan();
  const { tip, bindTooltip, hideTooltip } = useCollapsedTooltip(collapsed);
  // Hide what the backend would refuse anyway (visibility only; the API still authorizes).
  const groups = area.nav.map((g) => ({ ...g, items: g.items.filter((i) => can(i.permission)) })).filter((g) => g.items.length > 0);
  return (
    <>
      <nav aria-label={`${area.label} pages`} className={cx(styles.nav, collapsed && styles.navCollapsed)}>
        {groups.map((group, gi) => {
          const labelId = `${baseId}-g${gi}`;
          return (
            <div key={group.label} className={styles.group}>
              <p id={labelId} className={cx(styles.groupLabel, collapsed && styles.srOnly)}>
                {group.label}
              </p>
              <ul aria-labelledby={labelId} className={styles.list}>
                {group.items.map(({ to, label, icon: Icon }) => {
                  const tipProps = bindTooltip(label);
                  return (
                    <li key={to}>
                      <NavLink
                        to={to}
                        onClick={() => {
                          hideTooltip();
                          onNavigate?.();
                        }}
                        onMouseEnter={tipProps.onMouseEnter}
                        onMouseLeave={tipProps.onMouseLeave}
                        onFocus={tipProps.onFocus}
                        onBlur={tipProps.onBlur}
                        onPointerDown={tipProps.onPointerDown}
                        className={({ isActive }) => cx(styles.link, collapsed && styles.linkCollapsed, isActive && styles.active)}
                      >
                        <Icon aria-hidden="true" strokeWidth={2} />
                        <span className={cx(styles.linkLabel, collapsed && styles.srOnly)}>{label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      <CollapsedTooltip tip={tip} />
    </>
  );
}
