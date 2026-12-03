import { ArrowLeft, Ellipsis, FileText } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { invoicesApi, usersApi } from "../../api/endpoints";
import { toApiError, userMessage, type ApiError } from "../../api/errors";
import type { AuditEntry, InvoiceDetail } from "../../api/types";
import { useArea } from "../../app/navigation";
import { useCan } from "../../auth/session-context";
import { CopyField, KeyValueList } from "../../components/data/Data";
import { DataTable } from "../../components/data/DataTable";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { Skeleton, SkeletonText } from "../../components/feedback/Skeleton";
import { useToast } from "../../components/feedback/toast-context";
import { Inline, Stack } from "../../components/layout/Layout";
import { PageContainer } from "../../components/layout/Page";
import { Button, IconButton } from "../../components/ui/Button";
import { buttonClassName } from "../../components/ui/button-class";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { Dropdown, type DropdownItem } from "../../components/ui/Dropdown";
import { InvoiceStatusBadge, StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { actorLabel, describeAction } from "../../lib/audit-actions";
import { addDays, formatDate, formatDateTime, formatMoney, formatPlaceOfSupply, isZeroMoney } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import styles from "../pages.module.css";
import { DocumentPreview, type PreviewTarget } from "./DocumentPreview";

const FREQUENCY: Record<string, string> = { MONTHLY: "Billed monthly", QUARTERLY: "Billed quarterly", ANNUALLY: "Billed annually", ONE_TIME: "One-time charge" };

/** Billing frequency and service period as stored on the line (null on older invoices). */
function lineTerms(l: InvoiceDetail["lines"][number]): string {
  const parts: string[] = [];
  if (l.billingFrequency && FREQUENCY[l.billingFrequency]) parts.push(FREQUENCY[l.billingFrequency]!);
  if (l.servicePeriodStart && l.servicePeriodEnd) parts.push(`${formatDate(l.servicePeriodStart)} to ${formatDate(l.servicePeriodEnd)}`);
  return parts.join(" · ");
}
import { CancelInvoiceDialog, CreditNoteDialog } from "./InvoiceActions";

function PostalAddress({ a }: { a: { addressLine1: string; addressLine2: string | null; city: string; state: string; stateCode: string; postalCode: string; country: string } | undefined }) {
  if (!a) return <>–</>;
  return (
    <address className={styles.address}>
      {a.addressLine1}
      {a.addressLine2 && (
        <>
          <br />
          {a.addressLine2}
        </>
      )}
      <br />
      {a.city}, {a.state} {a.postalCode}
      <br />
      {a.country} · State code {a.stateCode}
    </address>
  );
}

function SupplierBankDetails({ bank }: { bank: NonNullable<InvoiceDetail["supplier"]["bank"]> }) {
  const rows = [
    ["Account", bank.accountName],
    ["Number", bank.accountNumber],
    ["IFSC", bank.ifsc],
    ["Bank", [bank.bankName, bank.branch].filter(Boolean).join(", ")],
  ].filter(([, v]) => Boolean(v));
  return (
    <div style={{ display: "grid", gap: "0.125rem" }}>
      {rows.map(([k, v]) => (
        <span key={k}>
          <span className="type-meta">{k}:</span> {v}
        </span>
      ))}
    </div>
  );
}

export function ActivityFeed({ items, names }: { items: AuditEntry[]; names?: Map<string, string> }) {
  if (!items.length) return <p className="type-meta">No activity recorded.</p>;
  return (
    <ol className={styles.feed}>
      {items.map((e) => {
        const { text, icon: Icon } = describeAction(e.action);
        const details = e.details && typeof e.details === "object" ? (e.details as Record<string, unknown>) : null;
        const reason = details && typeof details.reason === "string" ? details.reason : null;
        return (
          <li key={e.id} className={styles.feedItem}>
            <span className={styles.feedIcon} aria-hidden="true">
              {Icon ? <Icon strokeWidth={2} /> : <FileText strokeWidth={2} />}
            </span>
            <div className={styles.feedText}>
              <span className={styles.strong}>{actorLabel(e.actorType, e.actorId, names)}</span> · {Icon ? text : <span className="mono">{text}</span>}
              <time className={styles.feedTime} dateTime={e.createdAt}>
                {formatDateTime(e.createdAt)}
              </time>
              {reason && <p className={styles.bubble}>{reason}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The server's purge refusals and storage failures are written for people; show them as-is. */
function purgeError(e: ApiError): string {
  return e.code === "CONFLICT" || e.code === "DEPENDENCY_UNAVAILABLE" || e.code === "FORBIDDEN" ? e.message : userMessage(e);
}

/** Invoice details (blueprint 5.11 to 5.14). Finance sees the same page without the action menu. */
export function InvoiceDetailPage() {
  const { id = "" } = useParams();
  const area = useArea();
  const can = useCan();
  const { toast } = useToast();
  const base = `/${area.id}`;

  const inv = useApi((signal) => invoicesApi.get(id, { signal }), [id]);
  const history = useApi((signal) => invoicesApi.history(id, 100, { signal }), [id]);
  const users = useApi((signal) => usersApi.list({ signal }), [], can("users:read"));
  // Development/staging only: the endpoint answers 404 in production, which leaves the action hidden.
  const testPurge = useApi((signal) => invoicesApi.testPurgeStatus(id, { signal }), [id], can("invoices:purge_test"));
  const navigate = useNavigate();
  const names = users.data ? new Map(users.data.items.map((u) => [u.id, u.name])) : undefined;

  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const [dialog, setDialog] = useState<"cancel" | "credit" | "purge" | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  const back = (
    <Link to={`${base}/invoices`} className={styles.link}>
      <ArrowLeft aria-hidden="true" size={14} /> Invoices
    </Link>
  );

  if (inv.error && !inv.data) {
    return (
      <PageContainer>
        {inv.error.code === "NOT_FOUND" ? (
          <Card>
            <EmptyState art={FileText} tone="neutral" framed={false} headingLevel={1} title="This invoice does not exist" description="It may have been mistyped." actions={back} />
          </Card>
        ) : (
          <>
            <h1 className="type-title">Invoice</h1>
            <ErrorState title="The invoice could not be loaded" error={inv.error} onRetry={inv.reload} />
          </>
        )}
      </PageContainer>
    );
  }

  const d = inv.data;
  if (!d) {
    return (
      <PageContainer>
        <h1 className="sr-only">Invoice</h1>
        <Skeleton height="2rem" width="18rem" />
        <div className={styles.detail}>
          <Card>
            <SkeletonText lines={6} />
          </Card>
          <Card>
            <SkeletonText lines={4} />
          </Card>
        </div>
      </PageContainer>
    );
  }

  const done = (title: string) => () => {
    toast({ tone: "success", title });
    inv.reload();
    history.reload();
  };

  async function regenerate(docId: string) {
    setRegenerating(true);
    try {
      await invoicesApi.regenerate(docId);
      toast({ tone: "success", title: "PDF regeneration queued", description: "The status updates when the PDF is ready." });
      inv.reload();
      history.reload();
    } catch (e) {
      toast({ tone: "danger", title: "PDF could not be regenerated", description: userMessage(toApiError(e)) });
    } finally {
      setRegenerating(false);
    }
  }

  const open = d.status === "ISSUED";
  const menu: DropdownItem[] = [
    ...(can("credit_notes:issue") && open ? [{ id: "credit", label: "Issue credit note", onSelect: () => setDialog("credit") }] : []),
    ...(can("documents:regenerate") && d.documentStatus === "FAILED" ? [{ id: "regen", label: "Regenerate PDF", onSelect: () => void regenerate(d.id) }] : []),
    ...(can("invoices:cancel") && open ? [{ type: "separator" as const, id: "sep" }, { id: "cancel", label: "Cancel invoice", tone: "danger" as const, onSelect: () => setDialog("cancel") }] : []),
    ...(testPurge.data?.available
      ? [{ type: "separator" as const, id: "sep-purge" }, { id: "purge", label: "Delete test invoice", tone: "danger" as const, onSelect: () => setDialog("purge") }]
      : []),
  ];
  const intra = d.supplyType === "INTRA_STATE";
  const canView = can("documents:download") && d.documentStatus === "GENERATED";

  return (
    <PageContainer>
      {back}
      <header>
        <Stack gap={2}>
          <Inline gap={3} align="center">
            <h1 className={styles.docNumber}>{d.number}</h1>
            <span className={styles.badges}>
              <InvoiceStatusBadge status={d.status} credited={d.amounts.credited} />
              <StatusBadge domain="payment" value={d.paymentStatus} />
              <StatusBadge domain="document" value={d.documentStatus} />
            </span>
            <span className={styles.grow} />
            <Inline gap={2}>
              {canView && (
                <Button variant="secondary" icon={FileText} onClick={() => setPreview({ kind: "invoice", id: d.id, number: d.number })}>
                  View PDF
                </Button>
              )}
              {menu.length > 0 && (
                <Dropdown align="end" items={menu} trigger={(p) => <IconButton {...p} icon={Ellipsis} label="More invoice actions" disabled={regenerating} />} />
              )}
            </Inline>
          </Inline>
          <p className={styles.metaLine}>
            <span>Invoice date {formatDate(d.invoiceDate)}</span>
            <span>
              Source <span className="mono">{d.source}</span>
            </span>
            {d.sourceTransactionId && (
              <span>
                Transaction <CopyField value={d.sourceTransactionId} label="transaction ID" />
              </span>
            )}
          </p>
        </Stack>
      </header>

      <div className={styles.detail}>
        <div className={styles.column}>
          <DataTable
            compact
            caption="Line items"
            toolbar={<h2 className="type-heading">Line items</h2>}
            columns={[
              { id: "n", header: "#", cell: (l) => l.lineNo },
              {
                id: "item",
                header: "Item",
                cell: (l) => (
                  <span className={styles.cellStack}>
                    <span className={styles.strong}>{l.name}</span>
                    {l.description && <span className={styles.cellMeta}>{l.description}</span>}
                    {lineTerms(l) && <span className={styles.cellMeta}>{lineTerms(l)}</span>}
                    <span className={`${styles.cellMeta} mono`}>{l.productCode}</span>
                  </span>
                ),
              },
              { id: "hsn", header: "HSN/SAC", cell: (l) => <span className="mono">{l.hsnSac}</span> },
              { id: "qty", header: "Qty", align: "end", cell: (l) => (l.unit ? `${l.quantity} ${l.unit}` : l.quantity) },
              { id: "unit", header: "Unit price", align: "end", nowrap: true, cell: (l) => formatMoney(l.unitPrice) },
              { id: "disc", header: "Discount", align: "end", nowrap: true, cell: (l) => (isZeroMoney(l.discount) ? "–" : formatMoney(l.discount)) },
              { id: "taxable", header: "Taxable", align: "end", nowrap: true, cell: (l) => formatMoney(l.taxable) },
              { id: "rate", header: "GST %", align: "end", cell: (l) => `${l.gstRatePercent}%` },
              ...(intra
                ? [
                    { id: "cgst", header: "CGST", align: "end" as const, nowrap: true, cell: (l: InvoiceDetail["lines"][number]) => formatMoney(l.cgst) },
                    { id: "sgst", header: "SGST", align: "end" as const, nowrap: true, cell: (l: InvoiceDetail["lines"][number]) => formatMoney(l.sgst) },
                  ]
                : [{ id: "igst", header: "IGST", align: "end" as const, nowrap: true, cell: (l: InvoiceDetail["lines"][number]) => formatMoney(l.igst) }]),
              { id: "total", header: "Total", align: "end", nowrap: true, cell: (l) => <span className={styles.strong}>{formatMoney(l.total)}</span> },
            ]}
            rows={d.lines}
            rowKey={(l) => String(l.lineNo)}
            footer={
              <dl className={styles.totals}>
                <div>
                  <dt>Taxable</dt>
                  <dd>{formatMoney(d.amounts.taxable)}</dd>
                </div>
                {intra ? (
                  <>
                    <div>
                      <dt>CGST</dt>
                      <dd>{formatMoney(d.amounts.cgst)}</dd>
                    </div>
                    <div>
                      <dt>SGST</dt>
                      <dd>{formatMoney(d.amounts.sgst)}</dd>
                    </div>
                  </>
                ) : (
                  <div>
                    <dt>IGST</dt>
                    <dd>{formatMoney(d.amounts.igst)}</dd>
                  </div>
                )}
                <div className={styles.grandTotal}>
                  <dt>Total</dt>
                  <dd>{formatMoney(d.amounts.total)}</dd>
                </div>
                {!isZeroMoney(d.amounts.credited) && (
                  <div>
                    <dt>Credited</dt>
                    <dd>{formatMoney(d.amounts.credited)}</dd>
                  </div>
                )}
              </dl>
            }
          />

          <Card padded={false}>
            <CardBody>
              <Tabs
                label="Invoice records"
                defaultValue="credit"
                items={[
                  {
                    id: "credit",
                    label: "Credit notes",
                    count: d.creditNotes.length,
                    content: (
                      <DataTable
                        flush
                        caption="Credit notes"
                        columns={[
                          { id: "num", header: "Number", nowrap: true, cell: (c) => <span className="mono">{c.number}</span> },
                          { id: "kind", header: "Kind", cell: (c) => <StatusBadge domain="creditKind" value={c.kind} /> },
                          { id: "reason", header: "Reason", cell: (c) => c.reason },
                          { id: "date", header: "Date", nowrap: true, cell: (c) => formatDate(c.noteDate) },
                          { id: "total", header: "Total", align: "end", nowrap: true, cell: (c) => formatMoney(c.total) },
                          {
                            id: "pdf",
                            header: "PDF",
                            nowrap: true,
                            cell: (c) =>
                              c.documentStatus === "GENERATED" && can("documents:download") ? (
                                <Button size="sm" variant="ghost" onClick={() => setPreview({ kind: "credit-note", id: c.id, number: c.number })}>
                                  View PDF
                                </Button>
                              ) : c.documentStatus === "FAILED" && can("documents:regenerate") ? (
                                <Button size="sm" variant="ghost" loading={regenerating} onClick={() => void regenerate(c.id)}>
                                  Regenerate
                                </Button>
                              ) : (
                                <StatusBadge domain="document" value={c.documentStatus} />
                              ),
                          },
                        ]}
                        rows={d.creditNotes}
                        rowKey={(c) => c.id}
                        empty="No credit notes for this invoice."
                      />
                    ),
                  },
                  {
                    id: "activity",
                    label: "Activity",
                    content: history.error ? (
                      <ErrorState error={history.error} onRetry={history.reload} />
                    ) : history.data ? (
                      <ActivityFeed items={history.data.items} names={names} />
                    ) : (
                      <SkeletonText lines={4} />
                    ),
                  },
                ]}
              />
            </CardBody>
          </Card>
        </div>

        <div className={styles.column}>
          <Card padded={false}>
            <CardHeader title="Customer" />
            <CardBody>
              <KeyValueList
                items={[
                  { label: "Name", value: d.customer?.name ?? "–" },
                  { label: "Email", value: d.customer?.email ?? "–" },
                  { label: "Phone", value: d.customer?.phone ?? "–", hidden: !d.customer?.phone },
                  { label: "GSTIN", value: <span className="mono">{d.customer?.gstin}</span>, hidden: !d.customer?.gstin },
                  { label: "Customer ID", value: <span className="mono">{d.customer?.externalCustomerId}</span>, hidden: !d.customer?.externalCustomerId },
                  { label: "Billing address", value: <PostalAddress a={d.customer?.billingAddress} /> },
                  {
                    label: "Shipping address",
                    value: d.customer?.shippingAddress ? <PostalAddress a={d.customer.shippingAddress} /> : <span className="type-meta">Same as billing address</span>,
                  },
                ]}
              />
            </CardBody>
          </Card>
          <Card padded={false}>
            <CardHeader title="Supplier snapshot" description="Frozen from the supplier configuration at issue." />
            <CardBody>
              <KeyValueList
                items={[
                  { label: "Legal name", value: d.supplier?.legalName ?? "–" },
                  { label: "Trade name", value: d.supplier?.tradeName ?? "–", hidden: !d.supplier?.tradeName },
                  { label: "GSTIN", value: <span className="mono">{d.supplier?.gstin ?? "–"}</span> },
                  { label: "MSME / Udyam", value: <span className="mono">{d.supplier?.msmeNumber}</span>, hidden: !d.supplier?.msmeNumber },
                  { label: "Address", value: <PostalAddress a={d.supplier} /> },
                  {
                    label: "Contact",
                    value: [d.supplier?.email, d.supplier?.phone].filter(Boolean).join(" · "),
                    hidden: !d.supplier?.email && !d.supplier?.phone,
                  },
                  { label: "Website", value: d.supplier?.website ?? "–", hidden: !d.supplier?.website },
                  {
                    label: "Payment terms",
                    value: `${d.supplier?.paymentTerms || "Due on receipt"}${
                      typeof d.supplier?.paymentDueDays === "number"
                        ? ` · ${d.supplier.paymentDueDays} day${d.supplier.paymentDueDays === 1 ? "" : "s"} (due ${formatDate(addDays(d.invoiceDate, d.supplier.paymentDueDays))})`
                        : ""
                    }`,
                    hidden: !d.supplier,
                  },
                  {
                    label: "Bank details",
                    value: d.supplier?.bank ? <SupplierBankDetails bank={d.supplier.bank} /> : "–",
                    hidden: !d.supplier?.bank || ![d.supplier.bank.accountName, d.supplier.bank.accountNumber, d.supplier.bank.ifsc, d.supplier.bank.bankName, d.supplier.bank.branch].some(Boolean),
                  },
                  { label: "Invoice notes", value: <span style={{ whiteSpace: "pre-line" }}>{d.supplier?.invoiceNotes}</span>, hidden: !d.supplier?.invoiceNotes },
                  { label: "Signatory", value: d.supplier?.signatoryName ?? "–", hidden: !d.supplier?.signatoryName },
                  { label: "Place of supply", value: formatPlaceOfSupply(d.placeOfSupply, d.customer?.billingAddress?.state) },
                  { label: "Supply type", value: intra ? "Intra-state (CGST + SGST)" : "Inter-state (IGST)" },
                ]}
              />
            </CardBody>
          </Card>
          <Card padded={false}>
            <CardHeader title="Payment" />
            <CardBody>
              <KeyValueList
                items={[
                  { label: "Status", value: <StatusBadge domain="payment" value={d.paymentStatus} /> },
                  { label: "Method", value: d.payment?.method ?? "–", hidden: !d.payment },
                  { label: "Reference", value: d.payment?.transactionReference ? <CopyField value={d.payment.transactionReference} label="payment reference" /> : "–", hidden: !d.payment },
                  { label: "Order reference", value: <span className="mono">{d.payment?.orderReference}</span>, hidden: !d.payment?.orderReference },
                  { label: "Paid at", value: formatDateTime(d.payment?.paidAt), hidden: !d.payment?.paidAt },
                ]}
              />
            </CardBody>
          </Card>
          <Card padded={false}>
            <CardHeader title="Document" />
            <CardBody>
              <Stack gap={3}>
                <KeyValueList
                  items={[
                    { label: "PDF", value: <StatusBadge domain="document" value={d.documentStatus} /> },
                    { label: "SHA-256", value: d.pdfSha256 ? <CopyField value={d.pdfSha256} label="SHA-256 hash" /> : "–" },
                  ]}
                />
                {canView && (
                  <button type="button" className={buttonClassName({ variant: "secondary", size: "sm" })} onClick={() => setPreview({ kind: "invoice", id: d.id, number: d.number })}>
                    View PDF
                  </button>
                )}
              </Stack>
            </CardBody>
          </Card>
        </div>
      </div>

      <DocumentPreview target={preview} onClose={() => setPreview(null)} />
      {can("invoices:cancel") && (
        <CancelInvoiceDialog invoice={d} open={dialog === "cancel"} onClose={() => setDialog(null)} onDone={(r) => done(`Invoice cancelled. Credit note ${r.creditNote.number} issued.`)()} />
      )}
      {can("credit_notes:issue") && (
        <CreditNoteDialog invoice={d} open={dialog === "credit"} onClose={() => setDialog(null)} onDone={(r) => done(`Credit note ${r.creditNote.number} issued${r.replayed ? " (already issued earlier)" : ""}.`)()} />
      )}
      {testPurge.data?.available && (
        <ConfirmDialog
          open={dialog === "purge"}
          onClose={() => setDialog(null)}
          tone="danger"
          title={`Delete test invoice ${d.number}?`}
          description={
            <>
              This permanently deletes the invoice, its credit notes and their PDFs. It cannot be undone. The number is never issued again.
              {testPurge.data.pending && " A previous attempt did not finish; this retries it."}
            </>
          }
          confirmLabel="Delete permanently"
          describeError={purgeError}
          onConfirm={async () => {
            const r = await invoicesApi.purgeTest(d.id);
            toast({ tone: "success", title: r.status === "PURGED" ? `Test invoice ${r.invoiceNumber} deleted` : `Test invoice ${r.invoiceNumber} was already deleted` });
            navigate(`${base}/invoices`, { replace: true });
          }}
        />
      )}
    </PageContainer>
  );
}
