import { Kanban, Package, Receipt, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import { AppTile, IconBadge } from "../ui/Tile";
import styles from "./EmptyState.module.css";

export interface EmptyStateProps {
  title: ReactNode;
  /** One sentence. */
  description?: ReactNode;
  /** A primary action plus an optional secondary. Omit when the viewer cannot act. */
  actions?: ReactNode;
  /**
   * "apps": official fanned stack of app tiles, for "nothing here yet".
   * An icon: official icon-badge variant, for "nothing matches" or quiet states.
   */
  art?: "apps" | LucideIcon;
  /** Icon badge tone when `art` is an icon. neutral for quiet states such as no access. */
  tone?: "brand" | "neutral";
  /** false when the empty state sits inside an existing card or table. */
  framed?: boolean;
  /** 1 when the empty state is the whole page (not found, no access). */
  headingLevel?: 1 | 2 | 3;
  className?: string;
}

/**
 * Official empty state: picture, one sentence, one action. The "apps" picture is the official
 * Inventory, Billing, Projects stack with Billing in front, exactly as the live reference shows it.
 */
export function EmptyState({ title, description, actions, art = "apps", tone = "brand", framed = true, headingLevel = 2, className }: EmptyStateProps) {
  const H = `h${headingLevel}` as const;
  return (
    <div className={cx(styles.empty, framed && styles.framed, className)}>
      {art === "apps" ? (
        <div className={styles.art} aria-hidden="true">
          <AppTile app="inventory" icon={Package} />
          <AppTile app="billing" icon={Receipt} />
          <AppTile app="projects" icon={Kanban} />
        </div>
      ) : (
        <IconBadge icon={art} tone={tone} size="lg" />
      )}
      <H className={styles.title}>{title}</H>
      {description && <p className={styles.description}>{description}</p>}
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
