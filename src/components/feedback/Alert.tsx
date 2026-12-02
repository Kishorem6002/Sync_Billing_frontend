import { CircleCheck, CircleExclamationPoint, Info, TriangleExclamationPoint, type LucideIcon } from "lucide-react";
import { forwardRef, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./Alert.module.css";

export type AlertTone = "info" | "success" | "warning" | "danger";

const ICON: Record<AlertTone, LucideIcon> = { info: Info, success: CircleCheck, warning: TriangleExclamationPoint, danger: CircleExclamationPoint };

export interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Buttons on the right (for example "Try again"). */
  action?: ReactNode;
  /** role="alert" announces immediately; use for errors the user just caused. */
  live?: boolean;
  className?: string;
}

/**
 * Official alert (audit section 9): 10% tinted fill with a ring, 14px text. Danger text uses the
 * accessible override (official danger on its own tint is 3.61:1), warning text ink-800.
 */
export const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert({ tone = "info", title, children, action, live, className }, ref) {
  const Icon = ICON[tone];
  return (
    <div ref={ref} tabIndex={-1} role={live ? "alert" : undefined} className={cx(styles.alert, styles[tone], className)}>
      <Icon aria-hidden="true" strokeWidth={2} className={styles.icon} />
      <div className={styles.body}>
        {title && <p className={styles.title}>{title}</p>}
        {children && <div className={styles.text}>{children}</div>}
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
});
