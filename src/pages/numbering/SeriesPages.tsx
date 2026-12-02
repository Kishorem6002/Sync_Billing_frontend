import { ArrowLeft } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { seriesApi } from "../../api/endpoints";
import type { RegisterEntry, Series } from "../../api/types";
import { LoadMore } from "../../components/data/Data";
import { DataTable } from "../../components/data/DataTable";
import { Alert } from "../../components/feedback/Alert";
import { ErrorState } from "../../components/feedback/ErrorState";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { FilterChips } from "../../components/ui/Choice";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { formatCount, formatDate } from "../../lib/format";
import { usePagedApi, useApi } from "../../lib/use-api";
import styles from "../pages.module.css";

export function UsageBar({ s }: { s: Pick<Series, "nextNumber" | "maxNumber"> }) {
  const used = Math.max(0, s.nextNumber - 1);
  const pct = Math.min(100, (used / Math.max(1, s.maxNumber)) * 100);
  return (
    <div className={styles.usage}>
      <div className={styles.usageTrack} role="img" aria-label={`Counter at ${formatCount(used)} of ${formatCount(s.maxNumber)}`}>
        <div className={`${styles.usageFill} ${pct > 90 ? styles.usageWarn : ""}`} style={{ width: `${pct}%` }} />
      </div>
      <span className={styles.cellMeta}>
        {formatCount(used)} of {formatCount(s.maxNumber)}
        {pct > 90 ? " · nearly full" : ""}
      </span>
    </div>
  );
}

/** Invoice series (blueprint 5.16). Read only by design: the system creates series. */
export function SeriesListPage() {
  const q = useApi((signal) => seriesApi.list({ signal }), []);
  return (
    <PageContainer>
      <PageHeader title="Invoice series" description="Number series per financial year. Series are created by the system and cannot be edited here." />
      <DataTable
        caption="Invoice series"
        columns={[
          {
            id: "prefix",
            header: "Prefix",
            nowrap: true,
            cell: (s) => (
              <Link to={`/admin/series/${s.id}`} className={`${styles.link} mono`}>
                {s.prefix}
              </Link>
            ),
          },
          { id: "type", header: "Document", cell: (s) => (s.documentType === "INVOICE" ? "Invoice" : "Credit note") },
          { id: "fy", header: "FY", cell: (s) => <span className="mono">{s.fyCode}</span> },
          { id: "next", header: "Next number", align: "end", cell: (s) => formatCount(s.nextNumber) },
          { id: "usage", header: "Counter", cell: (s) => <UsageBar s={s} /> },
          { id: "res", header: "Reservations", align: "end", hideBelow: "lg", cell: (s) => formatCount(s.reservations.filter((r) => r.status === "OPEN").length) },
          { id: "status", header: "Status", cell: (s) => <StatusBadge domain="series" value={s.status} /> },
        ]}
        rows={q.data?.items}
        rowKey={(s) => s.id}
        loading={q.loading}
        notice={q.error && <ErrorState error={q.error} onRetry={q.reload} />}
        empty="No series yet. The first invoice of a financial year creates its series."
      />
    </PageContainer>
  );
}

type Kind = RegisterEntry["kind"];

/** Register of every number in a series, in order (blueprint 5.16). */
export function SeriesRegisterPage() {
  const { id = "" } = useParams();
  const [kind, setKind] = useState<Kind | undefined>();
  const [series, setSeries] = useState<Omit<Series, "reservations"> | null>(null);
  const load = useCallback(
    async (cursor: string | undefined, signal: AbortSignal) => {
      const page = await seriesApi.register(id, cursor ? Number(cursor) : 0, 100, { signal });
      setSeries(page.series);
      return { items: page.entries, nextCursor: page.nextCursor };
    },
    [id],
  );
  const reg = usePagedApi(load, [id]);
  const shown = useMemo(() => reg.items?.filter((e) => !kind || e.kind === kind), [reg.items, kind]);
  const unaccounted = reg.items?.filter((e) => e.kind === "UNACCOUNTED").length ?? 0;

  return (
    <PageContainer>
      <Link to="/admin/series" className={styles.link}>
        <ArrowLeft aria-hidden="true" size={14} /> Invoice series
      </Link>
      <PageHeader
        title={series ? <span className="mono">{series.prefix}</span> : "Register"}
        description={series ? `${series.documentType === "INVOICE" ? "Invoice" : "Credit note"} series for FY ${series.fyCode}. Every number in order, including reserved and voided ones.` : undefined}
      />
      {series && (
        <Alert tone="info">
          The register lists numbers below the next number apps will get ({formatCount(series.nextNumber)}). Reserved numbers at or above it, and invoices issued on them, appear here once the counter passes them; see Reservations for those ranges.
        </Alert>
      )}
      {unaccounted > 0 && (
        <Alert tone="danger" title="A gap in the register was found">
          {formatCount(unaccounted)} number{unaccounted === 1 ? " is" : "s are"} not accounted for in the rows loaded so far. This indicates a numbering defect. Contact engineering.
        </Alert>
      )}
      <DataTable
        caption="Register"
        toolbar={
          <>
            <FilterChips
              label="Kind (loaded rows only)"
              value={kind}
              onChange={setKind}
              options={[
                { value: "INVOICE", label: "Invoice" },
                { value: "CREDIT_NOTE", label: "Credit note" },
                { value: "RESERVED", label: "Reserved" },
                { value: "VOIDED", label: "Voided" },
                { value: "UNACCOUNTED", label: "Unaccounted" },
              ]}
            />
            <span className={styles.cellMeta}>Filters apply to the rows loaded below.</span>
          </>
        }
        columns={[
          { id: "num", header: "Number", nowrap: true, cell: (e) => <span className={`mono ${e.kind === "VOIDED" ? styles.struck : ""}`}>{e.number}</span> },
          { id: "kind", header: "Kind", cell: (e) => <StatusBadge domain="register" value={e.kind} /> },
          { id: "date", header: "Date", nowrap: true, cell: (e) => ("date" in e ? formatDate(e.date) : "–") },
          { id: "source", header: "Source", cell: (e) => ("source" in e ? <span className="mono">{e.source}</span> : "–") },
          {
            id: "doc",
            header: "Details",
            cell: (e) =>
              e.kind === "INVOICE" ? (
                <Link to={`/admin/invoices/${e.documentId}`} className={styles.link}>
                  View invoice
                </Link>
              ) : e.kind === "VOIDED" || e.kind === "RESERVED" ? (
                (e.note ?? "")
              ) : e.kind === "CREDIT_NOTE" ? (
                e.status
              ) : (
                ""
              ),
          },
        ]}
        rows={shown}
        rowKey={(e) => String(e.seq)}
        loading={reg.loading}
        notice={reg.error && <ErrorState error={reg.error} onRetry={reg.reload} />}
        empty={kind ? "No loaded rows of this kind." : "No numbers used yet."}
        footer={
          reg.items && (
            <>
              <LoadMore shown={reg.items.length} hasMore={!!reg.nextCursor} loading={reg.loadingMore} onLoadMore={() => void reg.loadMore()} noun="numbers" />
              {reg.moreError && <ErrorState error={reg.moreError} onRetry={() => void reg.loadMore()} />}
            </>
          )
        }
      />
    </PageContainer>
  );
}
