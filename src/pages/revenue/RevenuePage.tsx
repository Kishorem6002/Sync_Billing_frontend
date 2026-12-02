import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { analyticsApi, integrationsApi } from "../../api/endpoints";
import { useCan } from "../../auth/session-context";
import { Alert } from "../../components/feedback/Alert";
import { ErrorState } from "../../components/feedback/ErrorState";
import { Skeleton } from "../../components/feedback/Skeleton";
import { Inline } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Choice";
import { TextInput } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatCard } from "../../components/data/Data";
import { daysBetween, financialYear, formatCount, formatDate, formatMoney, isIsoDate, MAX_DAY_RANGE, MAX_RANGE_DAYS, monthStart, todayIst } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import styles from "../pages.module.css";
import { RevenueByPeriodCard, RevenueBySourceTable, StatusCountsTable, TotalsTable } from "./revenue-parts";

/** Why a date range cannot be used, or undefined when it can. Same rules for typed dates and links. */
function rangeProblem(from: string, to: string): string | undefined {
  if (!isIsoDate(from) || !isIsoDate(to)) return "Choose both dates.";
  if (from > to) return "The start date must be on or before the end date.";
  if (daysBetween(from, to) > MAX_RANGE_DAYS) return "Choose a range of 10 years or less.";
  return undefined;
}

/**
 * Revenue (blueprint 5.9). Filters live in the URL so a view can be shared, and each change adds a
 * history entry so Back undoes it. Dates from a link are checked before anything is requested.
 */
export function RevenuePage() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const today = todayIst();
  const fy = financialYear(today);

  const urlFrom = params.get("from");
  const urlTo = params.get("to");
  const linkHasDates = urlFrom !== null || urlTo !== null;
  const linkProblem = linkHasDates ? rangeProblem(urlFrom ?? fy.start, urlTo ?? today) : undefined;
  const from = linkHasDates && !linkProblem ? (urlFrom ?? fy.start) : fy.start;
  const to = linkHasDates && !linkProblem ? (urlTo ?? today) : today;

  const wantsDays = params.get("groupBy") === "day";
  const daysAllowed = daysBetween(from, to) < MAX_DAY_RANGE;
  const groupBy = wantsDays && daysAllowed ? "day" : "month";
  const integration = params.get("integration") ?? "";

  // The date boxes follow the URL (Back, Forward, a pasted link) until the user starts typing again.
  const source = `${from}|${to}`;
  const [draft, setDraft] = useState({ from, to, source });
  const [rangeError, setRangeError] = useState<string>();
  if (draft.source !== source) {
    setDraft({ from, to, source });
    setRangeError(undefined);
  }

  const query = useApi(
    (signal) => analyticsApi.revenue({ from, to, groupBy, integration: integration || undefined }, { signal }),
    [from, to, groupBy, integration],
    can("analytics:read"),
  );
  // FINANCE cannot list integrations (integrations:read), so it gets no source filter (blueprint section 9).
  const apps = useApi((signal) => integrationsApi.list({ signal }), [], can("integrations:read"));

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next);
  };

  function applyDates(e: FormEvent) {
    e.preventDefault();
    const problem = rangeProblem(draft.from, draft.to);
    setRangeError(problem);
    if (!problem) update({ from: draft.from, to: draft.to });
  }

  const preset = (f: string, t: string) => {
    setDraft({ from: f, to: t, source: `${f}|${t}` });
    setRangeError(undefined);
    update({ from: f, to: t });
  };

  const data = query.data;
  const refreshing = query.loading && !!data;

  return (
    <PageContainer>
      <PageHeader
        title="Revenue"
        description="Invoices are counted by invoice date and credit notes by credit-note date, so a credit note can fall in a later period than its invoice. Net revenue is not calculated here."
      />

      <Card>
        <form onSubmit={applyDates} noValidate className={styles.column}>
          <Inline gap={4} align="end">
            <label className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>From</span>
              <TextInput type="date" compact className={styles.dateInput} value={draft.from} max={draft.to} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
            </label>
            <label className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>To</span>
              <TextInput type="date" compact className={styles.dateInput} value={draft.to} min={draft.from} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} />
            </label>
            <Button type="submit" variant="secondary" size="sm">
              Apply dates
            </Button>
            <Inline gap={2}>
              <Button size="sm" variant="ghost" onClick={() => preset(monthStart(today), today)}>
                This month
              </Button>
              <Button size="sm" variant="ghost" onClick={() => preset(fy.start, today)}>
                This FY
              </Button>
              <Button size="sm" variant="ghost" onClick={() => preset(monthStart(today, 11), today)}>
                Last 12 months
              </Button>
            </Inline>
            <span className={styles.grow} />
            <div className={styles.toolbarField}>
              <span className={styles.toolbarLabel} aria-hidden="true">
                Group by
              </span>
              <Segmented
                name="rev-group"
                label="Group by"
                value={groupBy}
                onChange={(v) => update({ groupBy: v === "month" ? undefined : v })}
                options={[
                  { value: "month", label: "Month" },
                  { value: "day", label: "Day" },
                ]}
              />
            </div>
            {can("integrations:read") && (
              <label className={styles.toolbarField}>
                <span className={styles.toolbarLabel}>Source app</span>
                <Select compact value={integration} onChange={(e) => update({ integration: e.target.value || undefined })}>
                  <option value="">All sources</option>
                  {apps.data?.items.map((a) => (
                    <option key={a.id} value={a.code}>
                      {a.name} ({a.code})
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </Inline>
          {rangeError && (
            <Alert tone="danger" live>
              {rangeError}
            </Alert>
          )}
        </form>
      </Card>

      {linkProblem && (
        <Alert tone="warning">
          The dates in this link could not be used ({linkProblem.replace(/\.$/, "").toLowerCase()}). Showing this financial year instead.
        </Alert>
      )}
      {wantsDays && !daysAllowed && (
        <Alert tone="info">
          Daily figures are shown for ranges of up to {MAX_DAY_RANGE} days. This range is grouped by month; choose a shorter range to see days.
        </Alert>
      )}

      <p className={styles.updating} role="status">
        {refreshing ? "Updating figures…" : data ? `Showing ${formatDate(data.from)} to ${formatDate(data.to)}${data.integration ? `, source ${data.integration}` : ""}.` : ""}
      </p>

      {!can("analytics:read") ? (
        <Alert tone="danger">You do not have access to revenue analytics.</Alert>
      ) : query.error ? (
        <ErrorState title="Revenue could not be loaded" error={query.error} onRetry={query.reload} />
      ) : !data ? (
        <>
          <div className={styles.stats}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height="7rem" radius="xl" />
            ))}
          </div>
          <Card>
            <CardBody>
              <Skeleton height="12rem" />
            </CardBody>
          </Card>
        </>
      ) : (
        <div className={`${styles.column} ${refreshing ? styles.stale : ""}`} aria-busy={refreshing || undefined}>
          <div className={styles.stats}>
            <StatCard label="Invoiced total" value={formatMoney(data.invoices.totals.total)} footnote={`${formatCount(data.invoices.totals.count)} invoices, including cancelled ones`} />
            <StatCard label="Taxable value" value={formatMoney(data.invoices.totals.taxable)} footnote="Before GST" />
            <StatCard label="Credit notes" value={formatMoney(data.creditNotes.totals.total)} footnote={`${formatCount(data.creditNotes.totals.count)} credit notes, including cancellations`} />
            <StatCard label="Credited taxable value" value={formatMoney(data.creditNotes.totals.taxable)} footnote="Before GST" />
          </div>
          <RevenueByPeriodCard query={query} dimWhileLoading={false} />
          <TotalsTable data={data} />
          <RevenueBySourceTable query={query} caption="Revenue by source app" />
          <StatusCountsTable data={data} />
        </div>
      )}
    </PageContainer>
  );
}
