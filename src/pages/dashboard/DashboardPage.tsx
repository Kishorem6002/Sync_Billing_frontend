import { ArrowRight, CircleCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { analyticsApi, invoicesApi, operationsApi } from "../../api/endpoints";
import type { Metrics, RevenueSummary } from "../../api/types";
import { useArea } from "../../app/navigation";
import { useCan } from "../../auth/session-context";
import { KeyValueList, StatCard } from "../../components/data/Data";
import { DataTable } from "../../components/data/DataTable";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonText } from "../../components/feedback/Skeleton";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Choice";
import { Badge } from "../../components/ui/Badge";
import { addDays, financialYear, formatCount, formatDate, formatMoney, monthStart, periodsBetween, todayIst } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import { InvoiceRowCards, invoiceColumns } from "../invoices/invoice-columns";
import { RevenueBySourceTable, RevenueByPeriodCard } from "../revenue/revenue-parts";
import styles from "../pages.module.css";

type Range = "month" | "30d" | "fy";

function rangeFor(r: Range) {
  const today = todayIst();
  if (r === "month") return { from: monthStart(today), to: today, groupBy: "day" as const, label: "this month" };
  if (r === "30d") return { from: addDays(today, -29), to: today, groupBy: "day" as const, label: "the last 30 days" };
  const fy = financialYear(today);
  return { from: fy.start, to: today, groupBy: "month" as const, label: `FY ${fy.code.slice(0, 2)}-${fy.code.slice(2)}` };
}

/**
 * Headline figures. Everything, including the sparkline's periods and the date span, is taken from
 * the response (`data.from`, `data.to`, `data.groupBy`) so the labels always match the figures.
 */
function RevenueStats({ data, loading }: { data: RevenueSummary | undefined; loading: boolean }) {
  const trend = useMemo(() => {
    if (!data) return undefined;
    const by = new Map(data.invoices.byPeriod.map((p) => [p.period, Number(p.total)]));
    return periodsBetween(data.from, data.to, data.groupBy).map((p) => by.get(p) ?? 0);
  }, [data]);
  // Cancelled invoices are settled by their credit note, so they are not "unpaid".
  const unpaid = data?.invoiceStatusCounts.filter((c) => c.status === "ISSUED" && c.paymentStatus === "UNPAID").reduce((n, c) => n + c.count, 0);
  const span = data ? `${formatDate(data.from)} to ${formatDate(data.to)}` : "";
  const spanPrefix = span ? `${span}. ` : "";
  return (
    <div className={styles.stats}>
      <StatCard
        label="Invoiced total"
        loading={loading}
        value={formatMoney(data?.invoices.totals.total)}
        footnote={`${spanPrefix}Before credit notes and cancellations.`}
        trend={trend}
        trendLabel={`Invoiced amount per ${data?.groupBy ?? "day"}, ${span}`}
      />
      <StatCard label="Invoices issued" loading={loading} value={formatCount(data?.invoices.totals.count)} footnote={`${spanPrefix}Includes cancelled invoices.`} />
      <StatCard
        label="Credit notes"
        loading={loading}
        value={formatMoney(data?.creditNotes.totals.total)}
        footnote={`${formatCount(data?.creditNotes.totals.count)} issued, by credit-note date. Includes cancellations.`}
      />
      <StatCard label="Unpaid invoices" loading={loading} value={formatCount(unpaid)} footnote="Issued in this period, not cancelled, payment not recorded" />
    </div>
  );
}

function NeedsAttention({ m, base }: { m: Metrics; base: string }) {
  const rows = [
    { n: m.documents.failed, label: "PDFs failed to generate", to: `${base}/invoices?pdf=FAILED` },
    { n: m.events.FAILED ?? 0, label: "Events failed", to: `${base}/operations?tab=events&status=FAILED` },
    { n: m.callbacks.failed, label: "Callbacks failed", to: `${base}/operations?tab=callbacks&status=FAILED` },
    { n: (m.outbox.oldestPendingSeconds ?? 0) > 60 ? 1 : 0, label: `Outbox is ${formatCount(m.outbox.oldestPendingSeconds)} s behind`, to: undefined },
    { n: m.workersAlive === 0 ? 1 : 0, label: "No background workers are running", to: undefined },
  ].filter((r) => r.n > 0);
  if (!rows.length)
    return (
      <p className={styles.okLine}>
        <CircleCheck aria-hidden="true" strokeWidth={2} /> Everything is running.
      </p>
    );
  return (
    <ul className={styles.attention}>
      {rows.map((r) => (
        <li key={r.label}>
          <span>
            {r.to && <Badge tone="danger">{formatCount(r.n)}</Badge>} {r.label}
          </span>
          {r.to && (
            <Link to={r.to} className={styles.link}>
              Review <ArrowRight aria-hidden="true" size={14} />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

function SystemHealth({ m }: { m: Metrics }) {
  const lat = m.issuanceLatencySecondsLastHour && m.issuanceLatencySecondsLastHour.n > 0 ? m.issuanceLatencySecondsLastHour : null;
  const sec = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${v.toFixed(1)} s`);
  return (
    <KeyValueList
      items={[
        { label: "Issuance latency p50", value: lat ? sec(lat.p50) : "No invoices in the last hour" },
        { label: "Issuance latency p95", value: sec(lat?.p95), hidden: !lat },
        { label: "Workers alive", value: m.workersAlive < 0 ? "Unknown" : formatCount(m.workersAlive) },
        { label: "Outbox pending", value: formatCount(m.outbox.pending) },
        { label: "Oldest pending", value: m.outbox.oldestPendingSeconds === null ? "–" : `${formatCount(m.outbox.oldestPendingSeconds)} s` },
        { label: "PDFs generating", value: formatCount(m.documents.pending) },
        { label: "Events in progress", value: formatCount((m.events.ACCEPTED ?? 0) + (m.events.PROCESSING ?? 0)) },
        ...Object.entries(m.queues ?? {}).map(([q, counts]) => ({
          label: `Queue ${q}`,
          value: counts ? Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ") || "Empty" : "Unavailable",
        })),
      ]}
    />
  );
}

/** Admin and Finance dashboards (blueprint 5.7 and 5.8). Each card loads and fails on its own. */
export function DashboardPage() {
  const area = useArea();
  const can = useCan();
  const base = `/${area.id}`;
  const [range, setRange] = useState<Range>("month");
  // Recomputed only when the choice changes, so dependent memos are not rebuilt on every render.
  const r = useMemo(() => rangeFor(range), [range]);

  const revenue = useApi((signal) => analyticsApi.revenue({ from: r.from, to: r.to, groupBy: r.groupBy }, { signal }), [r.from, r.to, r.groupBy], can("analytics:read"));
  const metrics = useApi((signal) => operationsApi.metrics({ signal }), [], can("operations:read"));
  const recent = useApi((signal) => invoicesApi.list({ limit: 8 }, { signal }), [], can("invoices:read"));
  const today = todayIst();
  const yearFrom = monthStart(today, 11);
  const yearly = useApi(
    (signal) => analyticsApi.revenue({ from: yearFrom, to: today, groupBy: "month" }, { signal }),
    [yearFrom, today],
    area.id === "finance" && can("analytics:read"),
  );

  return (
    <PageContainer>
      <PageHeader
        title="Dashboard"
        description={area.id === "admin" ? "Billing activity and system health." : "Invoices and revenue."}
        actions={
          <Segmented<Range>
            name="dashboard-range"
            label="Period"
            value={range}
            onChange={(v) => setRange(v)}
            options={[
              { value: "month", label: "This month" },
              { value: "30d", label: "Last 30 days" },
              { value: "fy", label: "This FY" },
            ]}
          />
        }
      />

      {can("analytics:read") &&
        (revenue.error ? (
          <ErrorState title="Revenue could not be loaded" error={revenue.error} onRetry={revenue.reload} />
        ) : (
          <RevenueStats data={revenue.data} loading={revenue.loading} />
        ))}

      {can("operations:read") && (
        <div className={styles.split}>
          <Card padded={false}>
            <CardHeader title="Needs attention" />
            <CardBody>
              {metrics.error ? (
                <ErrorState error={metrics.error} onRetry={metrics.reload} />
              ) : metrics.data ? (
                <NeedsAttention m={metrics.data} base={base} />
              ) : (
                <SkeletonText lines={3} />
              )}
            </CardBody>
          </Card>
          <Card padded={false}>
            <CardHeader title="System health" description="From the server, as of now." />
            <CardBody>
              {metrics.error ? <ErrorState error={metrics.error} onRetry={metrics.reload} /> : metrics.data ? <SystemHealth m={metrics.data} /> : <SkeletonText lines={5} />}
            </CardBody>
          </Card>
        </div>
      )}

      {area.id === "finance" && can("analytics:read") && (
        <>
          <RevenueByPeriodCard query={yearly} />
          <RevenueBySourceTable query={revenue} caption={`Revenue by source app, ${r.label}`} />
        </>
      )}

      {can("invoices:read") && (
        <DataTable
          caption="Recent invoices"
          toolbar={
            <>
              <h2 className="type-heading">Recent invoices</h2>
              <span className={styles.grow} />
              <Link to={`${base}/invoices`} className={styles.link}>
                View all
              </Link>
            </>
          }
          columns={invoiceColumns(base, { compact: true })}
          rows={recent.data?.items}
          rowKey={(i) => i.id}
          loading={recent.loading}
          notice={recent.error && <ErrorState error={recent.error} onRetry={recent.reload} />}
          empty="No invoices yet. Invoices appear here when a connected app sends a paid transaction."
          mobile={<InvoiceRowCards rows={recent.data?.items} base={base} />}
        />
      )}
    </PageContainer>
  );
}
