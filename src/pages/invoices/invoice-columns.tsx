import { Link } from "react-router-dom";
import type { InvoiceListItem } from "../../api/types";
import type { Column } from "../../components/data/DataTable";
import { Checkbox } from "../../components/ui/Checkbox";
import { InvoiceStatusBadge, StatusBadge } from "../../components/ui/StatusBadge";
import { formatDate, formatMoney, isZeroMoney } from "../../lib/format";
import styles from "../pages.module.css";

/** Columns of the invoice table (blueprint 5.10). `base` is "/admin" or "/finance". */
export function invoiceColumns(base: string, opts: { compact?: boolean } = {}): Column<InvoiceListItem>[] {
  const cols: (Column<InvoiceListItem> | false)[] = [
    {
      id: "number",
      header: "Number",
      nowrap: true,
      cell: (r) => (
        <Link to={`${base}/invoices/${r.id}`} className={`${styles.rowLink} mono`}>
          {r.number}
        </Link>
      ),
    },
    { id: "date", header: "Invoice date", nowrap: true, cell: (r) => formatDate(r.invoiceDate) },
    { id: "customer", header: "Customer", cell: (r) => r.customerName ?? "–" },
    !opts.compact && { id: "source", header: "Source", hideBelow: "lg", cell: (r) => <span className="mono">{r.source}</span> },
    { id: "total", header: "Total", align: "end", nowrap: true, cell: (r) => <span className={styles.strong}>{formatMoney(r.total)}</span> },
    !opts.compact && { id: "credited", header: "Credited", align: "end", nowrap: true, hideBelow: "lg", cell: (r) => (isZeroMoney(r.credited) ? "" : formatMoney(r.credited)) },
    { id: "payment", header: "Payment", nowrap: true, cell: (r) => <StatusBadge domain="payment" value={r.paymentStatus} /> },
    { id: "status", header: "Status", nowrap: true, cell: (r) => <InvoiceStatusBadge status={r.status} credited={r.credited} /> },
    !opts.compact && { id: "pdf", header: "PDF", nowrap: true, cell: (r) => <StatusBadge domain="document" value={r.documentStatus} /> },
  ];
  return cols.filter((c): c is Column<InvoiceListItem> => c !== false);
}

/** Phone row cards (< 640px): number and status, customer, total. */
export function InvoiceRowCards({
  rows,
  base,
  selectedIds,
  onToggle,
}: {
  rows: InvoiceListItem[] | undefined;
  base: string;
  selectedIds?: ReadonlySet<string>;
  onToggle?: (id: string) => void;
}) {
  if (!rows?.length) return null;
  return (
    <ul className={styles.rowCards}>
      {rows.map((r) => (
        <li key={r.id}>
          <div className={styles.rowCardTop}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)" }}>
              {selectedIds && onToggle && (
                <Checkbox
                  checked={selectedIds.has(r.id)}
                  disabled={!r.isTest}
                  aria-label={`Select invoice ${r.number}`}
                  onChange={() => onToggle(r.id)}
                />
              )}
              <Link to={`${base}/invoices/${r.id}`} className={`${styles.rowLink} mono`}>
                {r.number}
              </Link>
            </span>
            <InvoiceStatusBadge status={r.status} credited={r.credited} />
          </div>
          <div className={styles.rowCardTop}>
            <span className={styles.cellMeta}>
              {r.customerName ?? "–"} · {formatDate(r.invoiceDate)}
            </span>
            <span className={`${styles.strong} num`}>{formatMoney(r.total)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
