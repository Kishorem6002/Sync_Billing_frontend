import { Search, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { integrationsApi, invoicesApi } from "../../api/endpoints";
import type { DocumentStatus, InvoiceStatus } from "../../api/types";
import { useArea } from "../../app/navigation";
import { useCan } from "../../auth/session-context";
import { LoadMore } from "../../components/data/Data";
import { DataTable } from "../../components/data/DataTable";
import { ErrorState } from "../../components/feedback/ErrorState";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { FilterChips } from "../../components/ui/Choice";
import { TextInput } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { usePagedApi, useApi } from "../../lib/use-api";
import styles from "../pages.module.css";
import { InvoiceRowCards, invoiceColumns } from "./invoice-columns";

const STATUSES = ["ISSUED", "CANCELLED"] as const;
const PDF = ["GENERATED", "PENDING", "FAILED"] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const pick = <T extends string>(v: string | null, allowed: readonly T[]) => (allowed as readonly string[]).includes(v ?? "") ? (v as T) : undefined;

/** Invoice listing (blueprint 5.10). Filters are kept in the URL so views can be shared and Back works. */
export function InvoiceListPage() {
  const area = useArea();
  const can = useCan();
  const base = `/${area.id}`;
  const [params, setParams] = useSearchParams();

  const filters = {
    number: params.get("number") ?? undefined,
    status: pick<InvoiceStatus>(params.get("status"), STATUSES),
    documentStatus: pick<DocumentStatus>(params.get("pdf"), PDF),
    from: DATE.test(params.get("from") ?? "") ? params.get("from")! : undefined,
    to: DATE.test(params.get("to") ?? "") ? params.get("to")! : undefined,
    integration: params.get("integration") ?? undefined,
  };
  const [numberDraft, setNumberDraft] = useState(filters.number ?? "");

  const list = usePagedApi((cursor, signal) => invoicesApi.list({ ...filters, limit: 50, cursor }, { signal }), [filters]);
  const apps = useApi((signal) => integrationsApi.list({ signal }), [], can("integrations:read"));

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next);
  };
  const anyFilter = Object.values(filters).some(Boolean);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ number: numberDraft.trim() || undefined });
  };

  return (
    <PageContainer>
      <PageHeader title="Invoices" description="Every invoice issued through Sync Billing, newest first." />
      <DataTable
        caption="Invoices"
        toolbar={
          <>
            <form role="search" onSubmit={onSearch} className={styles.toolbarField}>
              <label className={styles.toolbarLabel} htmlFor="inv-number">
                Invoice number (exact)
              </label>
              <TextInput
                id="inv-number"
                compact
                icon={Search}
                className={styles.search}
                placeholder="EFIQ/2627/00042"
                maxLength={20}
                spellCheck={false}
                value={numberDraft}
                onChange={(e) => setNumberDraft(e.target.value)}
              />
            </form>
            <div className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>Status</span>
              <FilterChips
                label="Invoice status"
                value={filters.status}
                onChange={(v) => update({ status: v })}
                options={[
                  { value: "ISSUED", label: "Issued" },
                  { value: "CANCELLED", label: "Cancelled" },
                ]}
              />
            </div>
            <div className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>PDF</span>
              <FilterChips
                label="PDF status"
                value={filters.documentStatus}
                onChange={(v) => update({ pdf: v })}
                options={[
                  { value: "GENERATED", label: "Ready" },
                  { value: "PENDING", label: "Generating" },
                  { value: "FAILED", label: "Failed" },
                ]}
              />
            </div>
            <label className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>Invoice date from</span>
              <TextInput type="date" compact className={styles.dateInput} value={filters.from ?? ""} max={filters.to} onChange={(e) => update({ from: e.target.value || undefined })} />
            </label>
            <label className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>to</span>
              <TextInput type="date" compact className={styles.dateInput} value={filters.to ?? ""} min={filters.from} onChange={(e) => update({ to: e.target.value || undefined })} />
            </label>
            {can("integrations:read") && (
              <label className={styles.toolbarField}>
                <span className={styles.toolbarLabel}>Source app</span>
                <Select compact value={filters.integration ?? ""} onChange={(e) => update({ integration: e.target.value || undefined })}>
                  <option value="">All sources</option>
                  {apps.data?.items.map((a) => (
                    <option key={a.id} value={a.code}>
                      {a.name} ({a.code})
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {anyFilter && (
              <Button
                variant="ghost"
                size="sm"
                icon={X}
                onClick={() => {
                  setNumberDraft("");
                  setParams(new URLSearchParams());
                }}
              >
                Clear filters
              </Button>
            )}
          </>
        }
        columns={invoiceColumns(base)}
        rows={list.items}
        rowKey={(r) => r.id}
        loading={list.loading}
        notice={list.error && <ErrorState error={list.error} onRetry={list.reload} />}
        empty={anyFilter ? "No invoices match these filters." : "No invoices yet. Invoices appear here when a connected app sends a paid transaction."}
        mobile={<InvoiceRowCards rows={list.items} base={base} />}
        footer={
          list.items && (
            <>
              <LoadMore shown={list.items.length} hasMore={!!list.nextCursor} loading={list.loadingMore} onLoadMore={() => void list.loadMore()} noun="invoices" />
              {list.moreError && <ErrorState error={list.moreError} onRetry={() => void list.loadMore()} />}
            </>
          )
        }
      />
    </PageContainer>
  );
}
