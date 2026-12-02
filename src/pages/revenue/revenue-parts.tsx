import { useId, useState } from "react";
import type { RevenueBlock, RevenueFigures, RevenueSummary } from "../../api/types";
import { BarChart } from "../../components/data/Data";
import { DataTable, type Column } from "../../components/data/DataTable";
import { ErrorState } from "../../components/feedback/ErrorState";
import { Skeleton } from "../../components/feedback/Skeleton";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Choice";
import { formatCount, formatDate, formatMoney, formatPeriod, periodsBetween } from "../../lib/format";
import type { ApiQuery } from "../../lib/use-api";
import { statusLabel } from "../../lib/status";
import styles from "../pages.module.css";

const moneyCol = <T extends RevenueFigures>(id: keyof RevenueFigures, header: string, strong = false): Column<T> => ({
  id,
  header,
  align: "end",
  nowrap: true,
  cell: (r) => (strong ? <strong>{formatMoney(String(r[id]))}</strong> : formatMoney(String(r[id]))),
});

function figureColumns<T extends RevenueFigures>(): Column<T>[] {
  return [
    { id: "count", header: "Count", align: "end", cell: (r) => formatCount(r.count) },
    moneyCol<T>("taxable", "Taxable"),
    moneyCol<T>("cgst", "CGST"),
    moneyCol<T>("sgst", "SGST"),
    moneyCol<T>("igst", "IGST"),
    moneyCol<T>("total", "Total", true),
  ];
}

/**
 * Revenue by source app (from `bySource`), invoices only. Renders its own loading and error
 * states so the page does not shift when the data arrives.
 */
export function RevenueBySourceTable({ query, caption }: { query: ApiQuery<RevenueSummary>; caption: string }) {
  return (
    <DataTable
      caption={caption}
      toolbar={<h2 className="type-heading">Revenue by source app</h2>}
      columns={[{ id: "source", header: "Source", cell: (r) => <span className="mono">{r.source}</span> }, ...figureColumns<RevenueBlock["bySource"][number]>()]}
      rows={query.error ? [] : query.data?.invoices.bySource}
      rowKey={(r) => r.source}
      loading={!query.data && query.loading}
      notice={query.error && <ErrorState error={query.error} onRetry={query.reload} />}
      empty={query.error ? "Not available." : "No invoices in this period."}
    />
  );
}

/**
 * Chart of invoices and credit notes per period, with a data table view (blueprint 5.8).
 * The periods come from the dates the server answered for (`data.from`, `data.to`,
 * `data.groupBy`), never from the current filters, so labels and figures always match even while
 * a newer request is in flight.
 */
export function RevenueByPeriodCard({ query, dimWhileLoading = true }: { query: ApiQuery<RevenueSummary>; /** False when a parent already dims the section. */ dimWhileLoading?: boolean }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const name = useId();
  const data = query.data;
  const groupBy = data?.groupBy ?? "month";
  const title = groupBy === "day" ? "Revenue by day" : "Revenue by month";
  const periods = data ? periodsBetween(data.from, data.to, data.groupBy) : [];
  const inv = new Map(data?.invoices.byPeriod.map((p) => [p.period, p]));
  const cn = new Map(data?.creditNotes.byPeriod.map((p) => [p.period, p]));
  const rows = periods.map((p) => ({ period: p, inv: inv.get(p), cn: cn.get(p) }));

  return (
    <Card padded={false}>
      <CardHeader
        title={title}
        description={data ? `Invoices by invoice date, credit notes by credit-note date. ${formatDate(data.from)} to ${formatDate(data.to)}.` : undefined}
        actions={
          <Segmented<"chart" | "table">
            name={name}
            label="Show as"
            value={view}
            onChange={(v) => setView(v)}
            options={[
              { value: "chart", label: "Chart" },
              { value: "table", label: "Table" },
            ]}
          />
        }
      />
      <CardBody>
        {query.error ? (
          <ErrorState error={query.error} onRetry={query.reload} />
        ) : !data ? (
          <Skeleton height="12rem" />
        ) : (
          <div className={dimWhileLoading && query.loading ? styles.stale : undefined} aria-busy={(dimWhileLoading && query.loading) || undefined}>
            {view === "chart" ? (
              <BarChart
                label={`${title}: invoiced and credited per ${groupBy}. Switch to Table for the figures.`}
                categories={periods.map(formatPeriod)}
                format={(n) => formatMoney(String(n))}
                series={[
                  { label: "Invoiced", tone: "primary", values: rows.map((r) => Number(r.inv?.total ?? 0)) },
                  { label: "Credit notes", tone: "secondary", values: rows.map((r) => Number(r.cn?.total ?? 0)) },
                ]}
              />
            ) : (
              <DataTable
                caption={`${title}, figures`}
                flush
                columns={[
                  { id: "period", header: groupBy === "day" ? "Day" : "Month", nowrap: true, cell: (r) => formatPeriod(r.period) },
                  { id: "count", header: "Invoices", align: "end", cell: (r) => formatCount(r.inv?.count ?? 0) },
                  { id: "inv", header: "Invoiced", align: "end", nowrap: true, cell: (r) => formatMoney(r.inv?.total ?? "0") },
                  { id: "cnCount", header: "Credit notes", align: "end", cell: (r) => formatCount(r.cn?.count ?? 0) },
                  { id: "cn", header: "Credited", align: "end", nowrap: true, cell: (r) => formatMoney(r.cn?.total ?? "0") },
                ]}
                rows={rows}
                rowKey={(r) => r.period}
              />
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

/** Totals strip for one block (taxable, CGST, SGST, IGST, total). */
export function TotalsTable({ data }: { data: RevenueSummary }) {
  const rows = [
    { id: "Invoices", ...data.invoices.totals },
    { id: "Credit notes", ...data.creditNotes.totals },
  ];
  return (
    <DataTable
      caption="Totals for the period"
      toolbar={<h2 className="type-heading">Totals</h2>}
      columns={[{ id: "kind", header: "Document", cell: (r) => <strong>{r.id}</strong> }, ...figureColumns<(typeof rows)[number]>()]}
      rows={rows}
      rowKey={(r) => r.id}
    />
  );
}

export function StatusCountsTable({ data }: { data: RevenueSummary }) {
  return (
    <DataTable
      caption="Invoices by status and payment"
      toolbar={<h2 className="type-heading">Invoices by status and payment</h2>}
      columns={[
        { id: "status", header: "Status", cell: (r) => statusLabel("invoice", r.status) },
        { id: "payment", header: "Payment", cell: (r) => statusLabel("payment", r.paymentStatus) },
        { id: "count", header: "Invoices", align: "end", cell: (r) => formatCount(r.count) },
      ]}
      rows={data.invoiceStatusCounts}
      rowKey={(r) => `${r.status}-${r.paymentStatus}`}
      empty="No invoices in this period."
    />
  );
}
