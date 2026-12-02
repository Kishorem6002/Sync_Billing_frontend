import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { cx } from "../../lib/cx";
import styles from "./Tile.module.css";

/** Official efiqone apps. Each owns one accent, used only for its tile and icon. */
export type EfiqApp = "hrm" | "ats" | "biometric" | "inventory" | "billing" | "appointments" | "projects";

export interface AppTileProps {
  app: EfiqApp;
  icon: LucideIcon;
  /** md 44px, sm 32px, xs 22px (sidebar links). */
  size?: "xs" | "sm" | "md";
  /** Accessible name when the tile is meaningful on its own; decorative otherwise. */
  label?: string;
  className?: string;
}

/** Solid app-colour tile with a white icon (stroke 2.25). The only place an app accent is used. */
export function AppTile({ app, icon: Icon, size = "md", label, className }: AppTileProps) {
  return (
    <span
      className={cx(styles.appTile, size !== "md" && styles[size], className)}
      style={{ "--app": `var(--app-${app})` } as CSSProperties}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Icon aria-hidden="true" strokeWidth={2.25} />
    </span>
  );
}

export interface IconBadgeProps {
  icon: LucideIcon;
  /** brand: official default (brand-50 with brand-600). neutral: ink tones for quiet states. */
  tone?: "brand" | "neutral";
  /** sm 32px, md 44px, lg 56px. */
  size?: "sm" | "md" | "lg";
  className?: string;
}

/** Soft tinted square holding an icon. Always decorative. */
export function IconBadge({ icon: Icon, tone = "brand", size = "md", className }: IconBadgeProps) {
  return (
    <span aria-hidden="true" className={cx(styles.iconBadge, tone === "neutral" && styles.neutral, size !== "md" && styles[size], className)}>
      <Icon strokeWidth={2} />
    </span>
  );
}
