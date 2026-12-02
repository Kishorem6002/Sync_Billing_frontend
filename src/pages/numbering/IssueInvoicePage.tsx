import { ArrowLeft, CircleCheck, Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { newIdempotencyKey } from "../../api/client";
import { catalogApi, seriesApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import type { AddressRequest, RequestBillingFrequency, ReservedInvoiceRequest } from "../../api/types";
import { Alert } from "../../components/feedback/Alert";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonText } from "../../components/feedback/Skeleton";
import { Inline, Stack } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Button, IconButton } from "../../components/ui/Button";
import { buttonClassName } from "../../components/ui/button-class";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { Checkbox } from "../../components/ui/Checkbox";
import { Field } from "../../components/ui/Field";
import { TextInput, Textarea } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { GST_STATE_CODES, GST_STATE_NAMES, formatRateBp } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import styles from "../pages.module.css";

interface AddressDraft {
  address_line_1: string;
  address_line_2: string;
  city: string;
  state: string;
  state_code: string;
  postal_code: string;
  country: string;
}

const emptyAddress = (): AddressDraft => ({
  address_line_1: "",
  address_line_2: "",
  city: "",
  state: "",
  state_code: "",
  postal_code: "",
  country: "India",
});

interface Item {
  key: number;
  product_code: string;
  name: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount: string;
  unit: string;
  billing_frequency: "" | RequestBillingFrequency;
  period_start: string;
  period_end: string;
}

const emptyItem = (key: number): Item => ({
  key,
  product_code: "",
  name: "",
  description: "",
  quantity: "1",
  unit_price: "",
  discount: "",
  unit: "",
  billing_frequency: "",
  period_start: "",
  period_end: "",
});
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const QTY = /^\d{1,9}(\.\d{1,3})?$/;
const BILLING_FREQUENCY_OPTIONS: Array<{ value: RequestBillingFrequency; label: string }> = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "annually", label: "Annually" },
  { value: "one_time", label: "One-time" },
  { value: "none", label: "None" },
];
const UNIT_SUGGESTIONS = ["subscription", "users", "seats", "pcs", "hours", "months"] as const;

function validateAddress(prefix: string, a: AddressDraft, e: Record<string, string>) {
  const req = (k: string, v: string, label: string) => !v.trim() && (e[`${prefix}.${k}`] = `Enter the ${label}.`);
  req("address_line_1", a.address_line_1, "address");
  req("city", a.city, "city");
  req("state", a.state, "state");
  if (!GST_STATE_CODES.includes(a.state_code)) e[`${prefix}.state_code`] = "Choose the GST state code.";
  if (!/^[0-9A-Za-z -]{3,12}$/.test(a.postal_code.trim())) e[`${prefix}.postal_code`] = "Enter the postal code.";
  req("country", a.country, "country");
}

function buildAddressPayload(a: AddressDraft): AddressRequest {
  return {
    address_line_1: a.address_line_1.trim(),
    ...(a.address_line_2.trim() && { address_line_2: a.address_line_2.trim() }),
    city: a.city.trim(),
    state: a.state.trim(),
    state_code: a.state_code,
    postal_code: a.postal_code.trim(),
    country: a.country.trim(),
  };
}

function AddressFields({
  prefix,
  value,
  onChange,
  err,
  stateCodeHint,
}: {
  prefix: string;
  value: AddressDraft;
  onChange: (next: AddressDraft) => void;
  err: (k: string) => string | undefined;
  stateCodeHint?: string;
}) {
  return (
    <>
      <Field label="Address line 1" error={err(`${prefix}.address_line_1`)} className={styles.span2}>
        <TextInput value={value.address_line_1} maxLength={200} onChange={(e) => onChange({ ...value, address_line_1: e.target.value })} />
      </Field>
      <Field label="Address line 2" optional className={styles.span2}>
        <TextInput value={value.address_line_2} maxLength={200} onChange={(e) => onChange({ ...value, address_line_2: e.target.value })} />
      </Field>
      <Field label="City" error={err(`${prefix}.city`)}>
        <TextInput value={value.city} maxLength={100} onChange={(e) => onChange({ ...value, city: e.target.value })} />
      </Field>
      <Field label="State" error={err(`${prefix}.state`)}>
        <TextInput value={value.state} maxLength={100} onChange={(e) => onChange({ ...value, state: e.target.value })} />
      </Field>
      <Field label="GST state code" hint={stateCodeHint} error={err(`${prefix}.state_code`)}>
        <Select value={value.state_code} onChange={(e) => onChange({ ...value, state_code: e.target.value })}>
          <option value="">Choose</option>
          {GST_STATE_CODES.map((s) => (
            <option key={s} value={s}>
              {s} — {GST_STATE_NAMES[s] ?? s}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Postal code" error={err(`${prefix}.postal_code`)}>
        <TextInput value={value.postal_code} maxLength={12} onChange={(e) => onChange({ ...value, postal_code: e.target.value })} />
      </Field>
      <Field label="Country" error={err(`${prefix}.country`)}>
        <TextInput value={value.country} maxLength={60} onChange={(e) => onChange({ ...value, country: e.target.value })} />
      </Field>
    </>
  );
}

/**
 * Issue an invoice on a reserved number (blueprint 5.17). One Idempotency-Key per form session:
 * resubmitting after a timeout or server error returns the same invoice instead of a second one.
 */
export function IssueInvoicePage() {
  const { id = "" } = useParams();
  const unitListId = useId();
  const series = useApi((signal) => seriesApi.list({ signal }), []);
  const products = useApi((signal) => catalogApi.products({ signal }), []);
  const reservation = series.data?.items.flatMap((s) => s.reservations.map((r) => ({ ...r, series: s }))).find((r) => r.id === id);

  const keyRef = useRef(newIdempotencyKey());
  const nextKey = useRef(2);
  const [c, setC] = useState({ external_customer_id: "", name: "", email: "", phone: "", gstin: "" });
  const [billingAddress, setBillingAddress] = useState<AddressDraft>(emptyAddress);
  const [sameAsBilling, setSameAsBilling] = useState(true);
  const [shippingAddress, setShippingAddress] = useState<AddressDraft>(emptyAddress);
  const [items, setItems] = useState<Item[]>([emptyItem(1)]);
  const [paid, setPaid] = useState(false);
  const [pay, setPay] = useState({ method: "", transaction_reference: "", paid_at: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ text: string; retry: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ id: string; number: string; replayed: boolean } | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const setItem = (key: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    const req = (k: string, v: string, label: string) => !v.trim() && (e[k] = `Enter the ${label}.`);
    req("customer.external_customer_id", c.external_customer_id, "customer ID");
    req("customer.name", c.name, "customer name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) e["customer.email"] = "Enter an email address like name@example.com.";
    if (c.gstin.trim() && c.gstin.trim().length !== 15) e["customer.gstin"] = "A GSTIN has 15 characters.";
    validateAddress("customer.billing_address", billingAddress, e);
    if (!sameAsBilling) validateAddress("customer.shipping_address", shippingAddress, e);
    items.forEach((it, i) => {
      if (!it.product_code) e[`items.${i}.product_code`] = "Choose a product.";
      if (!it.name.trim()) e[`items.${i}.name`] = "Enter the item name.";
      if (!QTY.test(it.quantity) || Number(it.quantity) <= 0) e[`items.${i}.quantity`] = "Up to 3 decimals, more than 0.";
      if (!MONEY.test(it.unit_price)) e[`items.${i}.unit_price`] = "Amount like 1200 or 1200.50.";
      if (it.discount && !MONEY.test(it.discount)) e[`items.${i}.discount`] = "Amount like 100 or 100.50.";
      if (it.unit.trim().length > 20) e[`items.${i}.unit`] = "Up to 20 characters.";
      const hasStart = Boolean(it.period_start);
      const hasEnd = Boolean(it.period_end);
      if (hasStart !== hasEnd) {
        e[`items.${i}.service_period.${hasStart ? "end" : "start"}`] = "Enter both start and end dates.";
      } else if (hasStart && hasEnd && it.period_start > it.period_end) {
        e[`items.${i}.service_period.end`] = "End date must be on or after start date.";
      }
    });
    if (paid) {
      req("payment.method", pay.method, "payment method");
      req("payment.transaction_reference", pay.transaction_reference, "payment reference");
      if (!pay.paid_at) e["payment.paid_at"] = "Enter when it was paid.";
    }
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setError({ text: `Check the ${Object.keys(e).length} highlighted field${Object.keys(e).length === 1 ? "" : "s"}.`, retry: false });
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const body: ReservedInvoiceRequest = {
      customer: {
        external_customer_id: c.external_customer_id.trim(),
        name: c.name.trim(),
        email: c.email.trim(),
        ...(c.phone.trim() && { phone: c.phone.trim() }),
        ...(c.gstin.trim() && { gstin: c.gstin.trim().toUpperCase() }),
        billing_address: buildAddressPayload(billingAddress),
        ...(!sameAsBilling && { shipping_address: buildAddressPayload(shippingAddress) }),
      },
      items: items.map((it) => ({
        product_code: it.product_code,
        name: it.name.trim(),
        ...(it.description.trim() && { description: it.description.trim() }),
        quantity: it.quantity,
        unit_price: it.unit_price,
        ...(it.discount && { discount: it.discount }),
        ...(it.unit.trim() && { unit: it.unit.trim() }),
        ...(it.billing_frequency && { billing_frequency: it.billing_frequency }),
        ...(it.period_start && it.period_end && { service_period: { start: it.period_start, end: it.period_end } }),
      })),
      // datetime-local has no zone; the portal works in IST.
      ...(paid && { payment: { method: pay.method.trim(), transaction_reference: pay.transaction_reference.trim(), paid_at: `${pay.paid_at}:00+05:30` } }),
    };
    setBusy(true);
    setError(null);
    try {
      setIssued(await seriesApi.useReservation(id, body, keyRef.current));
    } catch (err) {
      const x = toApiError(err);
      setErrors(x.fieldErrors);
      const retry = x.status >= 500 || x.status === 0 || x.code === "RATE_LIMITED";
      const text =
        x.code === "PRODUCT_NOT_CONFIGURED"
          ? `A product is not configured: ${x.message}`
          : x.code === "NO_RESERVED_NUMBER"
            ? `No reserved number is available: ${x.message}`
            : x.code === "GSTIN_INVALID"
              ? "The customer GSTIN is not valid."
              : x.code === "VALIDATION_FAILED"
                ? "Some fields were not accepted. Check the highlighted fields."
                : retry
                  ? `${userMessage(x)} Submitting again is safe: the same request never issues a second invoice.`
                  : userMessage(x);
      setError({ text, retry });
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Link to="/admin/reservations" className={styles.link}>
      <ArrowLeft aria-hidden="true" size={14} /> Reservations
    </Link>
  );

  if (issued) {
    return (
      <PageContainer>
        <Card>
          <EmptyState
            art={CircleCheck}
            framed={false}
            headingLevel={1}
            title={issued.replayed ? "This invoice was already issued" : "Invoice issued"}
            description={
              <>
                Number <span className="mono">{issued.number}</span>. The PDF is generated in the background.
              </>
            }
            actions={
              <Inline gap={2}>
                <Link to={`/admin/invoices/${issued.id}`} className={buttonClassName({ variant: "primary" })}>
                  View invoice
                </Link>
                <Link to="/admin/reservations" className={buttonClassName({ variant: "secondary" })}>
                  Back to reservations
                </Link>
              </Inline>
            }
          />
        </Card>
      </PageContainer>
    );
  }

  if (series.error) return <PageContainer>{back}<ErrorState error={series.error} onRetry={series.reload} /></PageContainer>;
  if (!series.data) return <PageContainer>{back}<h1 className="type-title">Issue invoice</h1><SkeletonText lines={6} /></PageContainer>;
  if (!reservation || reservation.status !== "OPEN") {
    return (
      <PageContainer>
        {back}
        <Card>
          <EmptyState art={CircleCheck} tone="neutral" framed={false} headingLevel={1} title="This reservation is not open" description="It may have been used up, voided or closed at year end." />
        </Card>
      </PageContainer>
    );
  }

  const err = (k: string) => errors[k];
  const activeProducts = products.data?.items.filter((p) => p.isActive) ?? [];

  return (
    <PageContainer>
      {back}
      <PageHeader
        title="Issue invoice"
        description={
          <>
            On the next free number of reservation <span className="mono">{reservation.series.prefix}{reservation.startNo} to {reservation.endNo}</span> ({reservation.purpose}). The server calculates GST and totals.
          </>
        }
      />
      <form noValidate onSubmit={submit}>
        <Stack gap={5}>
          {error && (
            <Alert ref={errorRef} tone={error.retry ? "warning" : "danger"} live>
              {error.text}
            </Alert>
          )}
          <Card padded={false}>
            <CardHeader title="Customer" />
            <CardBody>
              <div className={styles.formGrid}>
                <Field label="Customer name" error={err("customer.name")}>
                  <TextInput value={c.name} maxLength={200} onChange={(e) => setC({ ...c, name: e.target.value })} />
                </Field>
                <Field label="Customer ID" hint="Your reference for this customer." error={err("customer.external_customer_id")}>
                  <TextInput value={c.external_customer_id} maxLength={100} onChange={(e) => setC({ ...c, external_customer_id: e.target.value })} />
                </Field>
                <Field label="Email" error={err("customer.email")}>
                  <TextInput type="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} />
                </Field>
                <Field label="Phone" optional error={err("customer.phone")}>
                  <TextInput type="tel" maxLength={20} value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} />
                </Field>
                <Field label="GSTIN" optional hint="15 characters, for registered businesses." error={err("customer.gstin")}>
                  <TextInput className="mono" maxLength={15} value={c.gstin} onChange={(e) => setC({ ...c, gstin: e.target.value.toUpperCase() })} />
                </Field>
                <span />
                <h3 className={`type-label ${styles.span2}`} style={{ margin: "var(--space-2) 0 0" }}>
                  Bill To address
                </h3>
                <AddressFields
                  prefix="customer.billing_address"
                  value={billingAddress}
                  onChange={setBillingAddress}
                  err={err}
                  stateCodeHint="Must match the state name and customer GSTIN (if provided)."
                />
                <div className={styles.span2} style={{ marginTop: "var(--space-2)" }}>
                  <Checkbox
                    label="Shipping address is the same as billing address"
                    description="Untick to specify a separate Ship To address for delivery. Tax place of supply remains determined by the backend."
                    checked={sameAsBilling}
                    onChange={(e) => setSameAsBilling(e.target.checked)}
                  />
                </div>
                {!sameAsBilling && (
                  <>
                    <h3 className={`type-label ${styles.span2}`} style={{ margin: "var(--space-2) 0 0" }}>
                      Ship To address
                    </h3>
                    <AddressFields
                      prefix="customer.shipping_address"
                      value={shippingAddress}
                      onChange={setShippingAddress}
                      err={err}
                    />
                  </>
                )}
              </div>
            </CardBody>
          </Card>

          <Card padded={false}>
            <CardHeader
              title="Items"
              description="Products come from the catalogue, which sets HSN/SAC and the GST rate."
              actions={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Plus}
                  disabled={items.length >= 100}
                  onClick={() => setItems((l) => [...l, emptyItem(nextKey.current++)])}
                >
                  Add item
                </Button>
              }
            />
            <CardBody>
              <Stack gap={4}>
                {products.error && <ErrorState title="Products could not be loaded" error={products.error} onRetry={products.reload} />}
                {products.data && !activeProducts.length && <Alert tone="warning">No active products. Add one under Catalogue, Products and GST.</Alert>}
                {items.map((it, i) => (
                  <fieldset key={it.key} className={styles.lineItem}>
                    <div className={styles.lineItemHead}>
                      <legend className={styles.strong}>Item {i + 1}</legend>
                      {items.length > 1 && <IconButton icon={Trash2} size="sm" label={`Remove item ${i + 1}`} onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))} />}
                    </div>
                    <div className={`${styles.formGrid} ${styles.lineItemGrid}`}>
                      <Field label="Product" error={err(`items.${i}.product_code`)}>
                        <Select
                          value={it.product_code}
                          onChange={(e) => {
                            const p = activeProducts.find((x) => x.code === e.target.value);
                            setItem(it.key, { product_code: e.target.value, name: it.name || p?.name || "" });
                          }}
                        >
                          <option value="">Choose</option>
                          {activeProducts.map((p) => (
                            <option key={p.id} value={p.code}>
                              {p.name} ({p.code}, GST {formatRateBp(p.gstRateBp)})
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Name on invoice" error={err(`items.${i}.name`)}>
                        <TextInput value={it.name} maxLength={200} onChange={(e) => setItem(it.key, { name: e.target.value })} />
                      </Field>
                      <Field label="Quantity" hint="Count of seats, users or physical units." error={err(`items.${i}.quantity`)}>
                        <TextInput inputMode="decimal" value={it.quantity} onChange={(e) => setItem(it.key, { quantity: e.target.value })} />
                      </Field>
                      <Field label="Unit" optional hint="e.g. subscription, users, seats, pcs" error={err(`items.${i}.unit`)}>
                        <TextInput list={unitListId} maxLength={20} placeholder="subscription" value={it.unit} onChange={(e) => setItem(it.key, { unit: e.target.value })} />
                      </Field>
                      <Field label="Unit price (₹)" hint="Before GST" error={err(`items.${i}.unit_price`)}>
                        <TextInput inputMode="decimal" value={it.unit_price} onChange={(e) => setItem(it.key, { unit_price: e.target.value })} />
                      </Field>
                      <Field label="Discount (₹)" optional error={err(`items.${i}.discount`)}>
                        <TextInput inputMode="decimal" value={it.discount} onChange={(e) => setItem(it.key, { discount: e.target.value })} />
                      </Field>
                      <Field label="Billing frequency" optional hint="How often a plan bills (separate from quantity)." error={err(`items.${i}.billing_frequency`)}>
                        <Select value={it.billing_frequency} onChange={(e) => setItem(it.key, { billing_frequency: e.target.value as Item["billing_frequency"] })}>
                          <option value="">Not specified</option>
                          {BILLING_FREQUENCY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Service period start" optional error={err(`items.${i}.service_period.start`) || err(`items.${i}.service_period`)}>
                        <TextInput type="date" value={it.period_start} max={it.period_end || undefined} onChange={(e) => setItem(it.key, { period_start: e.target.value })} />
                      </Field>
                      <Field label="Service period end" optional error={err(`items.${i}.service_period.end`)}>
                        <TextInput type="date" value={it.period_end} min={it.period_start || undefined} onChange={(e) => setItem(it.key, { period_end: e.target.value })} />
                      </Field>
                      <Field label="Description" optional className={styles.span2}>
                        <Textarea rows={2} maxLength={500} value={it.description} onChange={(e) => setItem(it.key, { description: e.target.value })} />
                      </Field>
                    </div>
                  </fieldset>
                ))}
                <datalist id={unitListId}>
                  {UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </Stack>
            </CardBody>
          </Card>

          <Card padded={false}>
            <CardHeader title="Payment" />
            <CardBody>
              <Stack gap={4}>
                <Checkbox label="Payment already received" description="Leave unticked to issue the invoice as unpaid." checked={paid} onChange={(e) => setPaid(e.target.checked)} />
                {paid && (
                  <div className={styles.formGrid}>
                    <Field label="Method" hint="For example UPI, card, bank transfer." error={err("payment.method")}>
                      <TextInput maxLength={50} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} />
                    </Field>
                    <Field label="Payment reference" error={err("payment.transaction_reference")}>
                      <TextInput className="mono" maxLength={100} value={pay.transaction_reference} onChange={(e) => setPay({ ...pay, transaction_reference: e.target.value })} />
                    </Field>
                    <Field label="Paid at (IST)" error={err("payment.paid_at")}>
                      <TextInput type="datetime-local" value={pay.paid_at} onChange={(e) => setPay({ ...pay, paid_at: e.target.value })} />
                    </Field>
                  </div>
                )}
              </Stack>
            </CardBody>
          </Card>

          <Inline gap={2} justify="end" collapse>
            <Link to="/admin/reservations" className={buttonClassName({ variant: "secondary" })}>
              Cancel
            </Link>
            <Button type="submit" loading={busy}>
              {busy ? "Issuing" : "Issue invoice"}
            </Button>
          </Inline>
        </Stack>
      </form>
    </PageContainer>
  );
}
