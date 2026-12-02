import { ChevronDown, ChevronRight, RotateCw } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { integrationsApi, operationsApi, usersApi } from "../../api/endpoints";
import type { Callback, CallbackStatus, EventStatus, IntegrationEvent } from "../../api/types";
import { useCan } from "../../auth/session-context";
import { KeyValueList, LoadMore } from "../../components/data/Data";
import { DataTable } from "../../components/data/DataTable";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { Dialog } from "../../components/feedback/Dialog";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonText } from "../../components/feedback/Skeleton";
import { useToast } from "../../components/feedback/toast-context";
import { Stack } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Button, IconButton } from "../../components/ui/Button";
import { FilterChips } from "../../components/ui/Choice";
import { TextInput } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { actorLabel, describeAction } from "../../lib/audit-actions";
import { formatDateTime } from "../../lib/format";
import { useApi, usePagedApi } from "../../lib/use-api";
import styles from "../pages.module.css";

const EVENT_STATUSES: EventStatus[] = ["ACCEPTED", "PROCESSING", "COMPLETED", "FAILED"];
const CALLBACK_STATUSES: CallbackStatus[] = ["PENDING", "DELIVERED", "FAILED"];
const pick = <T extends string>(v: string | null, list: T[]) => (list as string[]).includes(v ?? "") ? (v as T) : undefined;

function AppFilter({ value, onChange }: { value: string | undefined; onChange: (v: string | undefined) => void }) {
  const apps = useApi((signal) => integrationsApi.list({ signal }), []);
  return (
    <label className={styles.toolbarField}>
      <span className={styles.toolbarLabel}>App</span>
      <Select compact value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">All apps</option>
        {apps.data?.items.map((a) => (
          <option key={a.id} value={a.code}>
            {a.name} ({a.code})
          </option>
        ))}
      </Select>
    </label>
  );
}

function EventsTab({ status, integration, update }: { status?: EventStatus; integration?: string; update: (p: Record<string, string | undefined>) => void }) {
  const can = useCan();
  const { toast } = useToast();
  const list = usePagedApi((cursor, signal) => operationsApi.events({ status, integration, cursor, limit: 50 }, { signal }), [status, integration]);
  const [detail, setDetail] = useState<IntegrationEvent | null>(null);
  const [replay, setReplay] = useState<IntegrationEvent | null>(null);
  return (
    <>
      <DataTable
        flush
        caption="Events received from connected apps"
        toolbar={
          <>
            <div className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>Status</span>
              <FilterChips label="Event status" value={status} onChange={(v) => update({ status: v })} options={EVENT_STATUSES.map((s) => ({ value: s, label: s[0] + s.slice(1).toLowerCase() }))} />
            </div>
            <AppFilter value={integration} onChange={(v) => update({ integration: v })} />
          </>
        }
        columns={[
          { id: "time", header: "Received", nowrap: true, cell: (e) => formatDateTime(e.createdAt) },
          { id: "app", header: "App", cell: (e) => <span className="mono">{e.integration.code}</span> },
          { id: "type", header: "Type", hideBelow: "lg", cell: (e) => (e.type === "INVOICE_REQUEST" ? "Invoice" : "Credit note") },
          { id: "tx", header: "Transaction", cell: (e) => <span className="mono">{e.sourceTransactionId}</span> },
          { id: "status", header: "Status", cell: (e) => <StatusBadge domain="event" value={e.status} /> },
          { id: "err", header: "Error", hideBelow: "lg", cell: (e) => (e.errorCode ? <span className="mono">{e.errorCode}</span> : "") },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            nowrap: true,
            cell: (e) => (
              <>
                <Button size="sm" variant="ghost" onClick={() => setDetail(e)}>
                  Details
                </Button>
                {e.status === "FAILED" && can("operations:replay") && (
                  <Button size="sm" variant="ghost" icon={RotateCw} onClick={() => setReplay(e)}>
                    Replay
                  </Button>
                )}
              </>
            ),
          },
        ]}
        rows={list.items}
        rowKey={(e) => e.id}
        loading={list.loading}
        notice={list.error && <ErrorState error={list.error} onRetry={list.reload} />}
        empty="No events match."
        footer={list.items && <LoadMore shown={list.items.length} hasMore={!!list.nextCursor} loading={list.loadingMore} onLoadMore={() => void list.loadMore()} noun="events" />}
      />
      <Dialog open={!!detail} onClose={() => setDetail(null)} title="Event" size="wide">
        {detail && (
          <KeyValueList
            items={[
              { label: "Event ID", value: <span className="mono">{detail.id}</span> },
              { label: "App", value: <span className="mono">{detail.integration.code}</span> },
              { label: "Status", value: <StatusBadge domain="event" value={detail.status} /> },
              { label: "Attempts", value: detail.attempts },
              { label: "Idempotency key", value: <span className="mono">{detail.idempotencyKey}</span> },
              { label: "Transaction", value: <span className="mono">{detail.sourceTransactionId}</span> },
              { label: "Error code", value: <span className="mono">{detail.errorCode}</span>, hidden: !detail.errorCode },
              { label: "Error message", value: detail.errorMessage, hidden: !detail.errorMessage },
              {
                label: "Invoice",
                value: detail.invoiceId ? (
                  <Link to={`/admin/invoices/${detail.invoiceId}`} className={styles.link}>
                    View invoice
                  </Link>
                ) : (
                  "–"
                ),
              },
              { label: "Received", value: formatDateTime(detail.createdAt) },
              { label: "Completed", value: formatDateTime(detail.completedAt) },
            ]}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={!!replay}
        onClose={() => setReplay(null)}
        title="Replay this event?"
        description="The event is processed again. Issuance is idempotent, so an invoice already issued for this transaction is not issued twice."
        confirmLabel="Replay event"
        reason={{ label: "Reason" }}
        onConfirm={async (reason) => {
          if (!replay) return;
          await operationsApi.replayEvent(replay.id, reason);
          toast({ tone: "success", title: "Replay queued" });
          list.reload();
        }}
      />
    </>
  );
}

function CallbackDetail({ id }: { id: string }) {
  const q = useApi((signal) => operationsApi.callback(id, { signal }), [id]);
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!q.data) return <SkeletonText lines={5} />;
  const c = q.data;
  return (
    <Stack gap={4}>
      <KeyValueList
        items={[
          { label: "Event", value: <span className="mono">{c.eventName}</span> },
          { label: "Status", value: <StatusBadge domain="callback" value={c.status} /> },
          { label: "Attempts", value: c.attempts },
          { label: "Last error", value: c.lastError, hidden: !c.lastError },
          { label: "Delivered", value: formatDateTime(c.deliveredAt) },
        ]}
      />
      <h3 className="type-label">Attempts</h3>
      {c.attemptLog.length ? (
        <ol className={styles.feed}>
          {c.attemptLog.map((a) => (
            <li key={a.id} className={styles.feedItem}>
              <span className={styles.feedIcon} aria-hidden="true">
                {a.attemptNo}
              </span>
              <div className={styles.feedText}>
                <span className={styles.strong}>{a.statusCode ? `HTTP ${a.statusCode}` : "No response"}</span> · {a.durationMs} ms
                <span className={`${styles.cellMeta} mono`} style={{ display: "block", overflowWrap: "anywhere" }}>
                  {a.url}
                </span>
                <time className={styles.feedTime} dateTime={a.createdAt}>
                  {formatDateTime(a.createdAt)}
                </time>
                {a.error && <p className={styles.bubble}>{a.error}</p>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="type-meta">No delivery attempts yet.</p>
      )}
      <h3 className="type-label">Payload</h3>
      <pre className={styles.pre}>{JSON.stringify(c.payload, null, 2)}</pre>
    </Stack>
  );
}

function CallbacksTab({ status, integration, update }: { status?: CallbackStatus; integration?: string; update: (p: Record<string, string | undefined>) => void }) {
  const can = useCan();
  const { toast } = useToast();
  const list = usePagedApi((cursor, signal) => operationsApi.callbacks({ status, integration, cursor, limit: 50 }, { signal }), [status, integration]);
  const [detail, setDetail] = useState<Callback | null>(null);
  const [replay, setReplay] = useState<Callback | null>(null);
  return (
    <>
      <DataTable
        flush
        caption="Callbacks sent to connected apps"
        toolbar={
          <>
            <div className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>Status</span>
              <FilterChips label="Callback status" value={status} onChange={(v) => update({ status: v })} options={CALLBACK_STATUSES.map((s) => ({ value: s, label: s[0] + s.slice(1).toLowerCase() }))} />
            </div>
            <AppFilter value={integration} onChange={(v) => update({ integration: v })} />
          </>
        }
        columns={[
          { id: "time", header: "Created", nowrap: true, cell: (c) => formatDateTime(c.createdAt) },
          { id: "app", header: "App", cell: (c) => <span className="mono">{c.integration.code}</span> },
          { id: "event", header: "Event", cell: (c) => <span className="mono">{c.eventName}</span> },
          { id: "status", header: "Status", cell: (c) => <StatusBadge domain="callback" value={c.status} /> },
          { id: "attempts", header: "Attempts", align: "end", hideBelow: "lg", cell: (c) => c.attempts },
          { id: "code", header: "Last HTTP", align: "end", hideBelow: "lg", cell: (c) => c.lastStatusCode ?? "–" },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            nowrap: true,
            cell: (c) => (
              <>
                <Button size="sm" variant="ghost" onClick={() => setDetail(c)}>
                  Details
                </Button>
                {c.status === "FAILED" && can("operations:replay") && (
                  <Button size="sm" variant="ghost" icon={RotateCw} onClick={() => setReplay(c)}>
                    Replay
                  </Button>
                )}
              </>
            ),
          },
        ]}
        rows={list.items}
        rowKey={(c) => c.id}
        loading={list.loading}
        notice={list.error && <ErrorState error={list.error} onRetry={list.reload} />}
        empty="No callbacks match."
        footer={list.items && <LoadMore shown={list.items.length} hasMore={!!list.nextCursor} loading={list.loadingMore} onLoadMore={() => void list.loadMore()} noun="callbacks" />}
      />
      <Dialog open={!!detail} onClose={() => setDetail(null)} title="Callback" size="wide">
        {detail && <CallbackDetail id={detail.id} />}
      </Dialog>
      <ConfirmDialog
        open={!!replay}
        onClose={() => setReplay(null)}
        title="Send this callback again?"
        description="The callback is queued for delivery again with the same signed payload."
        confirmLabel="Replay callback"
        reason={{ label: "Reason" }}
        onConfirm={async (reason) => {
          if (!replay) return;
          await operationsApi.replayCallback(replay.id, reason);
          toast({ tone: "success", title: "Callback queued" });
          list.reload();
        }}
      />
    </>
  );
}

/** Events and callbacks (blueprint 5.20). Tab and filters live in the URL. */
export function OperationsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "callbacks" ? "callbacks" : "events";
  const integration = params.get("integration") ?? undefined;
  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return (
    <PageContainer>
      <PageHeader title="Events and callbacks" description="Requests received from connected apps and the results sent back. Failed ones can be replayed." />
      <Tabs
        label="Operations"
        value={tab}
        onValueChange={(v) => setParams(new URLSearchParams({ tab: v, ...(integration ? { integration } : {}) }), { replace: true })}
        items={[
          { id: "events", label: "Events", content: <EventsTab status={pick(params.get("status"), EVENT_STATUSES)} integration={integration} update={update} /> },
          { id: "callbacks", label: "Callbacks", content: <CallbacksTab status={pick(params.get("status"), CALLBACK_STATUSES)} integration={integration} update={update} /> },
        ]}
      />
    </PageContainer>
  );
}

/** Audit log (blueprint 5.14). Cursor with `before`, filter by entity. */
export function AuditLogPage() {
  const [params, setParams] = useSearchParams();
  const entityType = params.get("entityType") ?? undefined;
  const entityId = params.get("entityId") ?? undefined;
  const [draft, setDraft] = useState({ entityType: entityType ?? "", entityId: entityId ?? "" });
  const [open, setOpen] = useState<string | null>(null);
  const list = usePagedApi((cursor, signal) => operationsApi.audit({ entityType, entityId, before: cursor, limit: 50 }, { signal }), [entityType, entityId]);
  const users = useApi((signal) => usersApi.list({ signal }), []);
  const names = users.data ? new Map(users.data.items.map((u) => [u.id, u.name])) : undefined;

  const apply = (e: FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (draft.entityType.trim()) next.set("entityType", draft.entityType.trim());
    if (draft.entityId.trim()) next.set("entityId", draft.entityId.trim());
    setParams(next);
  };

  return (
    <PageContainer>
      <PageHeader title="Audit log" description="Administrative and security events: who did what, and when." />
      <DataTable
        caption="Audit log"
        toolbar={
          <form onSubmit={apply} style={{ display: "contents" }}>
            <label className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>Entity type</span>
              <TextInput compact className="mono" placeholder="invoice" value={draft.entityType} onChange={(e) => setDraft({ ...draft, entityType: e.target.value })} />
            </label>
            <label className={styles.toolbarField}>
              <span className={styles.toolbarLabel}>Entity ID</span>
              <TextInput compact className="mono" value={draft.entityId} onChange={(e) => setDraft({ ...draft, entityId: e.target.value })} />
            </label>
            <Button type="submit" size="sm" variant="secondary">
              Apply
            </Button>
            {(entityType || entityId) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft({ entityType: "", entityId: "" });
                  setParams(new URLSearchParams());
                }}
              >
                Clear
              </Button>
            )}
          </form>
        }
        columns={[
          {
            id: "x",
            header: <span className="sr-only">Details</span>,
            cell: (a) => (
              <IconButton size="sm" icon={open === a.id ? ChevronDown : ChevronRight} label={open === a.id ? "Hide details" : "Show details"} aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)} />
            ),
          },
          { id: "time", header: "Time", nowrap: true, cell: (a) => formatDateTime(a.createdAt) },
          { id: "actor", header: "Actor", cell: (a) => actorLabel(a.actorType, a.actorId, names) },
          {
            id: "action",
            header: "Action",
            cell: (a) => (
              <span className={styles.cellStack}>
                <span>{describeAction(a.action).text}</span>
                {open === a.id && <pre className={styles.pre}>{JSON.stringify({ action: a.action, details: a.details }, null, 2)}</pre>}
              </span>
            ),
          },
          {
            id: "entity",
            header: "Entity",
            cell: (a) => (
              <span className={styles.cellStack}>
                <span className="mono">{a.entityType}</span>
                {a.entityId && <span className={`${styles.cellMeta} mono`}>{a.entityId}</span>}
              </span>
            ),
          },
          { id: "ip", header: "IP", hideBelow: "lg", cell: (a) => <span className="mono">{a.ip ?? "–"}</span> },
          { id: "req", header: "Request", hideBelow: "lg", cell: (a) => <span className={`${styles.cellMeta} mono`}>{a.requestId ?? "–"}</span> },
        ]}
        rows={list.items}
        rowKey={(a) => a.id}
        loading={list.loading}
        notice={list.error && <ErrorState error={list.error} onRetry={list.reload} />}
        empty="No audit entries match."
        footer={list.items && <LoadMore shown={list.items.length} hasMore={!!list.nextCursor} loading={list.loadingMore} onLoadMore={() => void list.loadMore()} noun="entries" />}
      />
    </PageContainer>
  );
}

