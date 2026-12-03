import { Search, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { integrationsApi, invoicesApi } from "../../api/endpoints";
import { ApiError, userMessage } from "../../api/errors";
import type { DocumentStatus, InvoiceStatus } from "../../api/types";
import { useArea } from "../../app/navigation";
import { useCan } from "../../auth/session-context";
import { LoadMore } from "../../components/data/Data";
import { DataTable } from "../../components/data/DataTable";
import { Alert } from "../../components/feedback/Alert";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/toast-context";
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
  const navigate = useNavigate();
  const { toast } = useToast();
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
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const list = usePagedApi((cursor, signal) => invoicesApi.list({ ...filters, limit: 5, cursor }, { signal }), [filters]);
  const apps = useApi((signal) => integrationsApi.list({ signal }), [], can("integrations:read"));
  // Development/staging only: 404 in production keeps selection and bulk deletion hidden.
  const purgeEnv = useApi((signal) => invoicesApi.testPurgeEnvironment({ signal }), [], can("invoices:purge_test"));
  const canBulkDelete = can("invoices:purge_test") && purgeEnv.data?.enabled === true;

  const visibleDeletableIds = new Set(list.items?.filter((r) => r.isTest === true).map((r) => r.id) ?? []);
  const selectedIds = [...selected].filter((id) => visibleDeletableIds.has(id));
  const selectedSet = new Set(selectedIds);

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setSelected(new Set());
    setBulkError(null);
    setParams(next);
  };
  const anyFilter = Object.values(filters).some(Boolean);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ number: numberDraft.trim() || undefined });
  };

  const toggleMobile = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function runBulkDelete() {
    setBulkError(null);
    const res = await invoicesApi.purgeTestBulk(selectedIds);
    const deletedCount = res.purged + res.alreadyPurged;
    if (res.failed.length === 0) {
      toast({
        tone: "success",
        title: `Deleted ${deletedCount} test ${deletedCount === 1 ? "invoice" : "invoices"}`,
        description: res.objectsDeleted > 0 ? `${res.objectsDeleted} stored PDF${res.objectsDeleted === 1 ? "" : "s"} removed from storage.` : undefined,
      });
      setSelected(new Set());
      list.reload();
      return;
    }
    setSelected(new Set(res.failed.map((f) => f.id)));
    list.reload();
    const firstErr = res.failed[0]!.reason;
    if (deletedCount > 0) {
      toast({ tone: "warning", title: `Deleted ${deletedCount} invoice(s), ${res.failed.length} failed`, description: firstErr });
    }
    setBulkError(res.failed.length === 1 ? firstErr : `${res.failed.length} invoices could not be deleted: ${firstErr}`);
    throw new ApiError(0, "DEPENDENCY_UNAVAILABLE", res.failed.length === 1 ? firstErr : `${res.failed.length} invoices could not be deleted: ${firstErr}`);
  }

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
                  setSelected(new Set());
                  setBulkError(null);
                  setParams(new URLSearchParams());
                }}
              >
                Clear filters
              </Button>
            )}
          </>
        }
        selection={
          canBulkDelete
            ? {
                selectedIds: selectedSet,
                onChange: (next) => {
                  setBulkError(null);
                  setSelected(next);
                },
                isSelectable: (r) => r.isTest === true,
                rowLabel: (r) => `Select invoice ${r.number}`,
                selectAllLabel: "Select all test invoices",
              }
            : undefined
        }
        selectionBar={
          canBulkDelete && selectedIds.length > 0 ? (
            <div className={styles.selectionBar} role="region" aria-label="Selected invoices">
              <span className={styles.selectionCount}>
                {selectedIds.length} {selectedIds.length === 1 ? "invoice" : "invoices"} selected
              </span>
              <div className={styles.selectionActions}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSelected(new Set());
                    setBulkError(null);
                  }}
                >
                  Clear selection
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  icon={Trash2}
                  onClick={() => {
                    setBulkError(null);
                    setConfirmDelete(true);
                  }}
                >
                  Delete selected
                </Button>
              </div>
            </div>
          ) : undefined
        }
        columns={invoiceColumns(base)}
        rows={list.items}
        rowKey={(r) => r.id}
        maxScrollHeight="19.5rem"
        onRowClick={(r) => navigate(`${base}/invoices/${r.id}`)}
        loading={list.loading}
        notice={
          bulkError || list.error ? (
            <>
              {bulkError && (
                <Alert tone="danger" live>
                  {bulkError}
                </Alert>
              )}
              {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
            </>
          ) : undefined
        }
        empty={anyFilter ? "No invoices match these filters." : "No invoices yet. Invoices appear here when a connected app sends a paid transaction."}
        mobile={
          <InvoiceRowCards
            rows={list.items}
            base={base}
            selectedIds={canBulkDelete ? selectedSet : undefined}
            onToggle={canBulkDelete ? toggleMobile : undefined}
          />
        }
        footer={
          list.items && (
            <>
              <LoadMore shown={list.items.length} hasMore={!!list.nextCursor} loading={list.loadingMore} onLoadMore={() => void list.loadMore()} noun="invoices" />
              {list.moreError && <ErrorState error={list.moreError} onRetry={() => void list.loadMore()} />}
            </>
          )
        }
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => {
          setConfirmDelete(false);
          setBulkError(null);
        }}
        tone="danger"
        title={`Delete ${selectedIds.length} test ${selectedIds.length === 1 ? "invoice" : "invoices"}?`}
        description="This permanently deletes the selected test invoices, their line items, any linked credit notes, and their stored PDFs from both database and storage. These invoice numbers will never be reused."
        confirmLabel={`Delete ${selectedIds.length === 1 ? "invoice" : `${selectedIds.length} invoices`}`}
        describeError={(e) => e.message || userMessage(e)}
        onConfirm={runBulkDelete}
      />
    </PageContainer>
  );
}
