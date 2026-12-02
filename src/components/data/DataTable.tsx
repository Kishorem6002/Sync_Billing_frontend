import { useId, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { Skeleton } from "../feedback/Skeleton";
import styles from "./DataTable.module.css";

export interface Column<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "start" | "end";
  /** Hide on narrow screens: "sm" below 640px, "lg" below 900px. */
  hideBelow?: "sm" | "lg";
  /** Keep the column on one line. */
  nowrap?: boolean;
}

export interface DataTableProps<T> {
  /** Accessible name of the table (visually hidden caption). */
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  /** Shown in the body when there are no rows (and not loading). */
  empty?: ReactNode;
  /** Error or other notice above the rows. */
  notice?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  /** Number of skeleton rows while the first page loads (blueprint: 8). */
  skeletonRows?: number;
  /** Phone layout (< 640px): replaces the table with this list, for example row cards. */
  mobile?: ReactNode;
  /** No card chrome, for a table placed inside another card. */
  flush?: boolean;
  className?: string;
}

/**
 * Official table card (audit section 9): toolbar, data table, footer band. Wide tables scroll
 * horizontally inside the card (the scroll region is focusable so it can be scrolled with the
 * keyboard); the page itself never scrolls sideways.
 */
export function DataTable<T>({ caption, columns, rows, rowKey, loading, empty, notice, toolbar, footer, skeletonRows = 8, mobile, flush, className }: DataTableProps<T>) {
  const captionId = useId();
  const showSkeleton = loading && !rows;
  // Phone list only when there are rows; skeletons and the empty message use the table.
  const useMobile = mobile !== undefined && !!rows && rows.length > 0;
  const colClass = (c: Column<T>) =>
    cx(c.align === "end" && styles.end, c.hideBelow === "sm" && styles.hideSm, c.hideBelow === "lg" && styles.hideLg, c.nowrap && styles.nowrap);

  return (
    <section className={cx(styles.card, flush && styles.flush, className)} aria-labelledby={captionId}>
      {toolbar && <div className={styles.toolbar}>{toolbar}</div>}
      {notice && <div className={styles.notice}>{notice}</div>}
      <div className={cx(styles.scroll, useMobile && styles.wideOnly)} role="region" aria-labelledby={captionId} tabIndex={0}>
        <table className={styles.table} aria-busy={loading || undefined}>
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.id} scope="col" className={colClass(c)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {showSkeleton &&
              Array.from({ length: skeletonRows }, (_, i) => (
                <tr key={`sk${i}`} aria-hidden="true">
                  {columns.map((c) => (
                    <td key={c.id} className={colClass(c)}>
                      <Skeleton height="0.875rem" width={c.align === "end" ? "4rem" : "70%"} />
                    </td>
                  ))}
                </tr>
              ))}
            {rows?.map((r) => (
              <tr key={rowKey(r)}>
                {columns.map((c) => (
                  <td key={c.id} className={colClass(c)}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
            {!loading && rows && rows.length === 0 && empty && (
              <tr>
                <td colSpan={columns.length} className={styles.empty}>
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {useMobile && <div className={styles.mobileOnly}>{mobile}</div>}
      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  );
}
