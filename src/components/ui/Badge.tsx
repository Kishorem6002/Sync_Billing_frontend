import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./Badge.module.css";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "brand";

export interface BadgeProps {
  tone?: BadgeTone;
  /** Leading status dot. On for statuses, off for plain labels such as a role. */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Official status badge. Meaning is always carried by the text, never by colour alone.
 * Domain-to-tone mapping lives in one place (blueprint section 2.3), not in screens.
 */
export function Badge({ tone = "neutral", dot = true, className, children }: BadgeProps) {
  return <span className={cx(styles.badge, tone !== "neutral" && styles[tone], dot && styles.dot, className)}>{children}</span>;
}
