import { Ban, FilePlus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { seriesApi } from "../../api/endpoints";
import { toApiError, userMessage, type ApiError } from "../../api/errors";
import type { Reservation, Series } from "../../api/types";
import { useCan } from "../../auth/session-context";
import { DataTable } from "../../components/data/DataTable";
import { Alert } from "../../components/feedback/Alert";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { Dialog } from "../../components/feedback/Dialog";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/toast-context";
import { Inline, Stack } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Button } from "../../components/ui/Button";
import { buttonClassName } from "../../components/ui/button-class";
import { Segmented } from "../../components/ui/Choice";
import { Field } from "../../components/ui/Field";
import { TextInput } from "../../components/ui/Input";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { financialYear, formatCount, formatDateTime, todayIst } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import styles from "../pages.module.css";

type Row = Reservation & { series: Series };

function ReserveDialog({ open, onClose, onDone, series }: { open: boolean; onClose: () => void; onDone: (r: Reservation) => void; series: Series[] }) {
  const currentFy = financialYear(todayIst()).code;
  const [fy, setFy] = useState(currentFy);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [purpose, setPurpose] = useState("");
  const [fe, setFe] = useState<{ start?: string; end?: string; purpose?: string; fy?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const s = series.find((x) => x.documentType === "INVOICE" && x.fyCode === fy);

  useEffect(() => {
    if (!open) return;
    setFy(currentFy);
    setStart("");
    setEnd("");
    setPurpose("");
    setFe({});
    setError(null);
  }, [open, currentFy]);

  async function submit() {
    const e: typeof fe = {};
    const a = Number(start);
    const b = Number(end);
    if (!/^\d{4}$/.test(fy)) e.fy = "Enter a 4-digit FY code such as 2627.";
    if (!Number.isInteger(a) || a < 1) e.start = "Enter a whole number.";
    else if (s && a < s.nextNumber) e.start = `Must be ${formatCount(s.nextNumber)} or higher (the next number apps would get).`;
    if (!Number.isInteger(b) || b < 1) e.end = "Enter a whole number.";
    else if (!e.start && b < a) e.end = "Must be the same as or after the start number.";
    else if (!e.start && b - a + 1 > 1000) e.end = "At most 1,000 numbers per reservation.";
    const p = purpose.trim();
    if (p.length < 3 || p.length > 200) e.purpose = "Enter a purpose between 3 and 200 characters.";
    setFe(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await seriesApi.reserve({ fyCode: fy, startNo: a, endNo: b, purpose: p }));
      onClose();
    } catch (err) {
      const x = toApiError(err);
      if (x.code === "RESERVATION_NOT_FUTURE") setFe({ start: x.message });
      else if (x.code === "RESERVATION_OVERLAP") setFe({ start: "This range overlaps an existing reservation." });
      else setError(x.code === "SUPPLIER_NOT_CONFIGURED" ? "Set a default supplier first (Catalogue, Suppliers)." : userMessage(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      title="Reserve invoice numbers"
      description="Reserved numbers are skipped by connected apps and can be used later for invoices raised here."
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void submit()}>
            Reserve
          </Button>
        </>
      }
    >
      <Stack gap={4}>
        <Field label="Financial year" hint="Four digits, for example 2627 for April 2026 to March 2027." error={fe.fy}>
          <TextInput inputMode="numeric" maxLength={4} value={fy} onChange={(e) => setFy(e.target.value)} className="mono" />
        </Field>
        <div className={styles.formGrid}>
          <Field label="Start number" hint={s ? `Next number is ${formatCount(s.nextNumber)}.` : "This FY has no series yet; it is created on reserve."} error={fe.start}>
            <TextInput inputMode="numeric" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="End number" hint="Up to 1,000 numbers." error={fe.end}>
            <TextInput inputMode="numeric" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Purpose" hint="3 to 200 characters. Recorded in the audit log." error={fe.purpose}>
          <TextInput maxLength={200} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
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

function VoidDialog({ row, onClose, onDone }: { row: Row | null; onClose: () => void; onDone: (n: number) => void }) {
  const [mode, setMode] = useState<"all" | "some">("all");
  const [seqs, setSeqs] = useState("");
  useEffect(() => {
    setMode("all");
    setSeqs("");
  }, [row]);
  const parse = () =>
    seqs
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
  return (
    <ConfirmDialog
      open={!!row}
      onClose={onClose}
      tone="danger"
      title="Void reserved numbers?"
      description={row ? `Range ${row.startNo} to ${row.endNo}. Voided numbers are never used again; they stay in the register as voided.` : undefined}
      confirmLabel="Void numbers"
      reason={{ label: "Note", hint: "Why these numbers will not be used. 3 to 300 characters." }}
      describeError={(e: ApiError) => userMessage(e)}
      onConfirm={async (note) => {
        if (!row) return;
        let list: number[] | undefined;
        if (mode === "some") {
          list = parse();
          if (!list.length || list.some((n) => !Number.isInteger(n) || n < row.startNo || n > row.endNo)) {
            throw new Error(`Enter numbers between ${row.startNo} and ${row.endNo}, separated by commas.`);
          }
        }
        const r = await seriesApi.voidNumbers(row.id, { seqs: list, note });
        onDone(r.voided.length);
      }}
    >
      <Segmented
        name="void-mode"
        label="Which numbers"
        value={mode}
        onChange={setMode}
        options={[
          { value: "all", label: "All unused" },
          { value: "some", label: "Chosen numbers" },
        ]}
      />
      {mode === "some" && (
        <Field label="Numbers to void" hint="Sequence numbers, separated by commas, for example 120, 121.">
          <TextInput value={seqs} onChange={(e) => setSeqs(e.target.value)} />
        </Field>
      )}
    </ConfirmDialog>
  );
}

/** Reserved invoice numbers (blueprint 5.17). The list comes from GET /series (up to 200 per series). */
export function ReservationsPage() {
  const can = useCan();
  const { toast } = useToast();
  const q = useApi((signal) => seriesApi.list({ signal }), []);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [voidRow, setVoidRow] = useState<Row | null>(null);
  const manage = can("reservations:manage");

  const rows: Row[] | undefined = q.data?.items
    .filter((s) => s.documentType === "INVOICE")
    .flatMap((s) => s.reservations.map((r) => ({ ...r, series: s })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <PageContainer>
      <PageHeader
        title="Reservations"
        description="Invoice numbers held back from connected apps, for invoices raised here."
        actions={
          manage && (
            <Button icon={Plus} onClick={() => setReserveOpen(true)}>
              Reserve numbers
            </Button>
          )
        }
      />
      <Alert tone="info">Reserved numbers can only be used in their own financial year. Numbers still unused at year end are voided automatically.</Alert>
      <DataTable
        caption="Reservations"
        columns={[
          {
            id: "range",
            header: "Range",
            nowrap: true,
            cell: (r) => (
              <span className="mono">
                {r.series.prefix}
                {String(r.startNo).padStart(r.series.padWidth, "0")} to {String(r.endNo).padStart(r.series.padWidth, "0")}
              </span>
            ),
          },
          { id: "count", header: "Numbers", align: "end", cell: (r) => formatCount(r.endNo - r.startNo + 1) },
          { id: "purpose", header: "Purpose", cell: (r) => r.purpose },
          { id: "fy", header: "FY", cell: (r) => <span className="mono">{r.series.fyCode}</span> },
          { id: "status", header: "Status", cell: (r) => <StatusBadge domain="reservation" value={r.status} /> },
          { id: "created", header: "Created", nowrap: true, hideBelow: "lg", cell: (r) => formatDateTime(r.createdAt) },
          {
            id: "actions",
            header: <span className="sr-only">Actions</span>,
            nowrap: true,
            cell: (r) =>
              manage && r.status === "OPEN" ? (
                <Inline gap={2} nowrap>
                  <Link to={`/admin/reservations/${r.id}/issue`} className={buttonClassName({ variant: "secondary", size: "sm" })}>
                    <FilePlus aria-hidden="true" size={16} /> Issue invoice
                  </Link>
                  <Button size="sm" variant="ghost" icon={Ban} onClick={() => setVoidRow(r)}>
                    Void
                  </Button>
                </Inline>
              ) : (
                <Link to={`/admin/series/${r.seriesId}`} className={styles.link}>
                  Register
                </Link>
              ),
          },
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        loading={q.loading}
        notice={q.error && <ErrorState error={q.error} onRetry={q.reload} />}
        empty="No reservations yet."
        footer={rows && <span>Used and voided counts per reservation are shown in each series register.</span>}
      />
      {manage && (
        <>
          <ReserveDialog
            open={reserveOpen}
            series={q.data?.items ?? []}
            onClose={() => setReserveOpen(false)}
            onDone={(r) => {
              toast({ tone: "success", title: `Numbers ${r.startNo} to ${r.endNo} reserved` });
              q.reload();
            }}
          />
          <VoidDialog
            row={voidRow}
            onClose={() => setVoidRow(null)}
            onDone={(n) => {
              toast({ tone: "success", title: `${formatCount(n)} number${n === 1 ? "" : "s"} voided` });
              q.reload();
            }}
          />
        </>
      )}
    </PageContainer>
  );
}
