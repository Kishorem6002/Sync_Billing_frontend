import { useId, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { Skeleton } from "../feedback/Skeleton";
import { Checkbox } from "../ui/Checkbox";
import styles from "./DataTable.module.css";

export interface DataTableSelection<T> {
  selectedIds: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  isSelectable?: (row: T) => boolean;
  rowLabel?: (row: T) => string;
  selectAllLabel?: string;
}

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
  /** Optional row click handler; ignores clicks on interactive elements inside the row. */
  onRowClick?: (row: T) => void;
  /** Optional checkbox row selection with select-all header; reveals checkboxes on row hover or active selection. */
  selection?: DataTableSelection<T>;
  /** Action band rendered above the table when rows are selected. */
  selectionBar?: ReactNode;
  /** Optional vertical max-height on the scroll region (enables sticky-header inner scrolling). */
  maxScrollHeight?: string;
  /** Tighter cell padding for multi-column detail tables so they fit without horizontal overflow. */
  compact?: boolean;
  /** No card chrome, for a table placed inside another card. */
  flush?: boolean;
  className?: string;
}

const INTERACTIVE_SELECTOR = "a, button, input, select, textarea, label, [role='button'], [role='link']";

/**
 * Official table card (audit section 9): toolbar, data table, footer band. Wide tables scroll
 * horizontally inside the card (the scroll region is focusable so it can be scrolled with the
 * keyboard); the page itself never scrolls sideways.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  loading,
  empty,
  notice,
  toolbar,
  footer,
  skeletonRows = 8,
  mobile,
  onRowClick,
  selection,
  selectionBar,
  maxScrollHeight,
  compact,
  flush,
  className,
}: DataTableProps<T>) {
  const captionId = useId();
  const showSkeleton = loading && !rows;
  // Phone list only when there are rows; skeletons and the empty message use the table.
  const useMobile = mobile !== undefined && !!rows && rows.length > 0;
  const colClass = (c: Column<T>) =>
    cx(c.align === "end" && styles.end, c.hideBelow === "sm" && styles.hideSm, c.hideBelow === "lg" && styles.hideLg, c.nowrap && styles.nowrap);

  const selectableRows = selection && rows ? rows.filter((r) => selection.isSelectable?.(r) ?? true) : [];
  const selectedInView = selection ? selectableRows.filter((r) => selection.selectedIds.has(rowKey(r))).length : 0;
  const allSelected = selectableRows.length > 0 && selectedInView === selectableRows.length;
  const someSelected = selectedInView > 0 && !allSelected;
  const hasSelection = (selection?.selectedIds.size ?? 0) > 0;

  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selection.selectedIds);
    if (allSelected) {
      for (const r of selectableRows) next.delete(rowKey(r));
    } else {
      for (const r of selectableRows) next.add(rowKey(r));
    }
    selection.onChange(next);
  };

  const toggleOne = (id: string) => {
    if (!selection) return;
    const next = new Set(selection.selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  };

  const totalCols = columns.length + (selection ? 1 : 0);

  return (
    <section className={cx(styles.card, flush && styles.flush, compact && styles.compact, hasSelection && styles.selecting, className)} aria-labelledby={captionId}>
      {toolbar && <div className={styles.toolbar}>{toolbar}</div>}
      {selectionBar}
      {notice && <div className={styles.notice}>{notice}</div>}
      <div className={cx(styles.scroll, useMobile && styles.wideOnly)} role="region" aria-labelledby={captionId} tabIndex={0} style={maxScrollHeight ? { maxHeight: maxScrollHeight, overflowY: "auto", overscrollBehavior: "contain" } : undefined}>
        <table className={styles.table} aria-busy={loading || undefined}>
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead>
            <tr>
              {selection && (
                <th scope="col" className={styles.checkCol}>
                  <span className={styles.headerCheck}>
                    <Checkbox
                      checked={allSelected}
                      indeterminate={someSelected}
                      disabled={selectableRows.length === 0}
                      aria-label={selection.selectAllLabel ?? "Select all rows"}
                      onChange={toggleAll}
                    />
                  </span>
                </th>
              )}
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
                  {selection && (
                    <td className={styles.checkCol}>
                      <Skeleton height="1.25rem" width="1.25rem" />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.id} className={colClass(c)}>
                      <Skeleton height="0.875rem" width={c.align === "end" ? "4rem" : "70%"} />
                    </td>
                  ))}
                </tr>
              ))}
            {rows?.map((r) => {
              const id = rowKey(r);
              const isSelected = selection?.selectedIds.has(id) ?? false;
              const canSelect = selection ? (selection.isSelectable?.(r) ?? true) : false;
              return (
                <tr
                  key={id}
                  className={cx(onRowClick && styles.clickable, isSelected && styles.rowSelected)}
                  onClick={
                    onRowClick
                      ? (e) => {
                          if ((e.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return;
                          onRowClick(r);
                        }
                      : undefined
                  }
                >
                  {selection && (
                    <td className={styles.checkCol}>
                      <span className={styles.rowCheck}>
                        <Checkbox
                          checked={isSelected}
                          disabled={!canSelect}
                          aria-label={selection.rowLabel?.(r) ?? "Select row"}
                          onChange={() => toggleOne(id)}
                        />
                      </span>
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.id} className={colClass(c)}>
                      {c.cell(r)}
                    </td>
                  ))}
                </tr>
              );
            })}
            {!loading && rows && rows.length === 0 && empty && (
              <tr>
                <td colSpan={totalCols} className={styles.empty}>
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
