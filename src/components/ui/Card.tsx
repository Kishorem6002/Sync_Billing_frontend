import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./Card.module.css";

type CardTag = "div" | "section" | "article" | "aside" | "li";

export interface CardProps {
  as?: CardTag;
  /**
   * true (default): 24px padding for simple content.
   * false: no padding, for cards built from CardHeader, CardBody and CardFooter or holding a table.
   */
  padded?: boolean;
  /** Hover lift for cards that are themselves a link or button target. */
  interactive?: boolean;
  /** Official danger-zone card. */
  tone?: "default" | "danger";
  className?: string;
  children: ReactNode;
  id?: string;
  "aria-labelledby"?: string;
  "aria-label"?: string;
}

/** Official card. Use padded={false} with the section parts below. */
export function Card({ as: Tag = "div", padded = true, interactive, tone = "default", className, children, ...rest }: CardProps) {
  return (
    <Tag className={cx(styles.card, padded && styles.padded, interactive && styles.interactive, tone === "danger" && styles.danger, className)} {...rest}>
      {children}
    </Tag>
  );
}

export interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Buttons or a dropdown, aligned right; wraps below the title on narrow cards. */
  actions?: ReactNode;
  /** Heading level for the page outline. Default h2. */
  headingLevel?: 2 | 3 | 4;
  /** Id for the heading, so the card can be aria-labelledby it. */
  titleId?: string;
}

export function CardHeader({ title, description, actions, headingLevel = 2, titleId }: CardHeaderProps) {
  const H = `h${headingLevel}` as const;
  return (
    <div className={styles.header}>
      <div className={styles.headerText}>
        <H id={titleId} className={styles.title}>
          {title}
        </H>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx(styles.body, className)}>{children}</div>;
}

/** Official settings-card footer on ink-50: a short note on the left, actions on the right. */
export function CardFooter({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx(styles.footer, className)}>{children}</div>;
}
