import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Crumb } from "../../app/route-handle";
import styles from "./Breadcrumbs.module.css";

/** Official breadcrumb: chevron separators, current page in ink-900 600 with aria-current. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className={styles.root}>
      <ol className={styles.list}>
        {items.map((c, i) => {
          const current = i === items.length - 1;
          return (
            <li key={c.to + c.label} className={styles.item}>
              {i > 0 && <ChevronRight aria-hidden="true" strokeWidth={2} className={styles.sep} />}
              {current ? (
                <span aria-current="page" className={styles.current}>
                  {c.label}
                </span>
              ) : (
                <Link to={c.to} className={styles.link}>
                  {c.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
