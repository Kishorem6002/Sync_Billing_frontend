import type { ReactNode } from "react";
import { Inline } from "./Layout";
import styles from "./Page.module.css";

/** Page-width column inside the shell's <main>: max 80rem, sections 24px apart. */
export function PageContainer({ children }: { children: ReactNode }) {
  return <div className={styles.page}>{children}</div>;
}

export interface PageHeaderProps {
  title: ReactNode;
  /** One line in ink-500. */
  description?: ReactNode;
  /** Page actions, primary last. They stack full width on phones (official rule). */
  actions?: ReactNode;
}

/** Left-aligned page heading at app scale (24px / 600), with the page's one <h1>. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {actions && (
        <Inline gap={2} collapse className={styles.actions}>
          {actions}
        </Inline>
      )}
    </header>
  );
}
