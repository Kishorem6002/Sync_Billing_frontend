import { useEffect, useState } from "react";
import { newIdempotencyKey } from "../../api/client";
import { invoicesApi } from "../../api/endpoints";
import { toApiError, userMessage, type ApiError } from "../../api/errors";
import type { CreditNoteResult, InvoiceDetail } from "../../api/types";
import { Alert } from "../../components/feedback/Alert";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { Dialog } from "../../components/feedback/Dialog";
import { Stack } from "../../components/layout/Layout";
import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Choice";
import { Field } from "../../components/ui/Field";
import { TextInput, Textarea } from "../../components/ui/Input";
import { formatMoney } from "../../lib/format";
import { DataTable } from "../../components/data/DataTable";

const describe = (e: ApiError) => {
  switch (e.code) {
    case "INVOICE_CANCELLED":
      return "This invoice is already cancelled.";
    case "CREDIT_EXCEEDS_INVOICE":
      return "The credit is more than the amount still open on this invoice or line.";
    case "IDEMPOTENCY_KEY_REUSED":
      return "This request was already sent with different details. Close the dialog and start again.";
    default:
      return userMessage(e);
  }
};

/**
 * Cancel (blueprint 5.11). One Idempotency-Key per opening of the dialog: a double click or a
 * retry after a lost response is answered with the same credit note, never a second one.
 */
export function CancelInvoiceDialog({ invoice, open, onClose, onDone }: { invoice: InvoiceDetail; open: boolean; onClose: () => void; onDone: (r: CreditNoteResult) => void }) {
  const [key, setKey] = useState(newIdempotencyKey);
  useEffect(() => {
    if (open) setKey(newIdempotencyKey());
  }, [open]);
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      tone="danger"
      title={`Cancel invoice ${invoice.number}?`}
      description="Cancelling issues a full credit note for the open amount. The invoice number stays in the register. This cannot be undone."
      confirmLabel="Cancel invoice"
      reason={{ label: "Reason" }}
      describeError={describe}
      onConfirm={async (reason) => onDone(await invoicesApi.cancel(invoice.id, reason, key))}
    />
  );
}

/**
 * Credit note (blueprint 5.11). PARTIAL asks for a taxable value per line; the server computes GST
 * and totals, so no amounts are calculated here.
 */
export function CreditNoteDialog({ invoice, open, onClose, onDone }: { invoice: InvoiceDetail; open: boolean; onClose: () => void; onDone: (r: CreditNoteResult) => void }) {
  const [key, setKey] = useState(newIdempotencyKey);
  const [kind, setKind] = useState<"FULL" | "PARTIAL">("PARTIAL");
  const [reason, setReason] = useState("");
  const [values, setValues] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<{ reason?: string; lines?: string; byLine?: Record<number, string> }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKey(newIdempotencyKey());
    setKind("PARTIAL");
    setReason("");
    setValues({});
    setErrors({});
    setError(null);
  }, [open]);

  async function submit() {
    const e: typeof errors = { byLine: {} };
    const r = reason.trim();
    if (r.length < 3 || r.length > 300) e.reason = "Enter a reason between 3 and 300 characters.";
    const lines: { line_no: number; taxable_value: string }[] = [];
    if (kind === "PARTIAL") {
      for (const l of invoice.lines) {
        const v = (values[l.lineNo] ?? "").trim();
        if (!v) continue;
        if (!/^\d{1,12}(\.\d{1,2})?$/.test(v) || Number(v) <= 0) e.byLine![l.lineNo] = "Enter an amount like 250 or 250.50.";
        else lines.push({ line_no: l.lineNo, taxable_value: v });
      }
      if (!lines.length && !Object.keys(e.byLine!).length) e.lines = "Enter a taxable value for at least one line.";
    }
    setErrors(e);
    if (e.reason || e.lines || Object.keys(e.byLine!).length) return;
    setBusy(true);
    setError(null);
    try {
      const res = await invoicesApi.credit(invoice.id, kind === "FULL" ? { kind, reason: r } : { kind, reason: r, lines }, key);
      onDone(res);
      onClose();
    } catch (err) {
      setError(describe(toApiError(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      size="wide"
      title={`Issue credit note for ${invoice.number}`}
      description="The server calculates GST and totals from the taxable values you enter."
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void submit()}>
            Issue credit note
          </Button>
        </>
      }
    >
      <Stack gap={4}>
        <Segmented
          name="credit-kind"
          label="Credit type"
          value={kind}
          onChange={setKind}
          options={[
            { value: "PARTIAL", label: "Partial" },
            { value: "FULL", label: "Full (all open amounts)" },
          ]}
        />
        {kind === "PARTIAL" && (
          <>
            {errors.lines && <Alert tone="danger">{errors.lines}</Alert>}
            <DataTable
              flush
              caption="Taxable value to credit per line"
              columns={[
                { id: "n", header: "#", cell: (l) => l.lineNo },
                { id: "item", header: "Item", cell: (l) => l.name },
                { id: "tax", header: "Invoiced taxable", align: "end", nowrap: true, cell: (l) => formatMoney(l.taxable) },
                {
                  id: "credit",
                  header: "Credit taxable value",
                  cell: (l) => (
                    <TextInput
                      compact
                      inputMode="decimal"
                      aria-label={`Credit taxable value for line ${l.lineNo}, ${l.name}`}
                      invalid={!!errors.byLine?.[l.lineNo]}
                      placeholder="0.00"
                      value={values[l.lineNo] ?? ""}
                      onChange={(e) => setValues((v) => ({ ...v, [l.lineNo]: e.target.value }))}
                    />
                  ),
                },
              ]}
              rows={invoice.lines}
              rowKey={(l) => String(l.lineNo)}
            />
            {Object.entries(errors.byLine ?? {}).map(([n, m]) => (
              <Alert key={n} tone="danger">
                Line {n}: {m}
              </Alert>
            ))}
          </>
        )}
        <Field label="Reason" hint="Stored with the credit note and recorded in the audit log. 3 to 300 characters." error={errors.reason}>
          <Textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && (
          <Alert tone="danger" live>
            {error}
          </Alert>
        )}
      </Stack>
    </Dialog>
  );
}
