import { ImageIcon, Pencil, Plus, Star } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { catalogApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import type { Product, Supplier, SupplierInput } from "../../api/types";
import { useCan } from "../../auth/session-context";
import { DataTable } from "../../components/data/DataTable";
import { Alert } from "../../components/feedback/Alert";
import { Dialog } from "../../components/feedback/Dialog";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/toast-context";
import { Inline, Stack } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { buttonClassName } from "../../components/ui/button-class";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { Checkbox } from "../../components/ui/Checkbox";
import { Field } from "../../components/ui/Field";
import { Textarea, TextInput } from "../../components/ui/Input";
import { Tabs } from "../../components/ui/Tabs";
import { formatDate, formatRateBp } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import styles from "../pages.module.css";
import { BrandingAssetsGrid, SupplierBrandingDialog } from "./SupplierBranding";

/** Dialog shell for a create/edit form: validates, submits once, maps server field errors. */
function FormDialog({ open, title, description, onClose, submitLabel, onSubmit, children, error, busy }: { open: boolean; title: string; description?: string; onClose: () => void; submitLabel: string; onSubmit: () => void; children: ReactNode; error: string | null; busy: boolean }) {
  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      size="wide"
      title={title}
      description={description}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={onSubmit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <Stack gap={4}>
        {children}
        {error && (
          <Alert tone="danger" live>
            {error}
          </Alert>
        )}
      </Stack>
    </Dialog>
  );
}

// ---------------- Products ----------------

function ProductDialog({ product, open, onClose, onSaved }: { product: Product | null; open: boolean; onClose: () => void; onSaved: (p: Product) => void }) {
  const [f, setF] = useState({ code: "", name: "", hsnSac: "", rate: "18", isActive: true });
  const [fe, setFe] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF(product ? { code: product.code, name: product.name, hsnSac: product.hsnSac, rate: String(product.gstRateBp / 100), isActive: product.isActive } : { code: "", name: "", hsnSac: "", rate: "18", isActive: true });
    setFe({});
    setError(null);
  }, [open, product]);

  async function submit() {
    const e: Record<string, string> = {};
    if (!product && !/^[A-Za-z0-9_.-]{1,64}$/.test(f.code)) e.code = "Letters, digits, dot, dash or underscore; up to 64.";
    if (!f.name.trim()) e.name = "Enter the product name.";
    if (!/^\d{4,8}$/.test(f.hsnSac)) e.hsnSac = "4 to 8 digits.";
    const rate = Number(f.rate);
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(f.rate) || rate > 100) e.gstRateBp = "A percentage from 0 to 100, up to 2 decimals.";
    setFe(e);
    if (Object.keys(e).length) return;
    const gstRateBp = Math.round(rate * 100);
    setBusy(true);
    setError(null);
    try {
      const saved = product
        ? await catalogApi.updateProduct(product.id, { name: f.name.trim(), hsnSac: f.hsnSac, gstRateBp, isActive: f.isActive })
        : await catalogApi.createProduct({ code: f.code, name: f.name.trim(), hsnSac: f.hsnSac, gstRateBp, isActive: f.isActive });
      onSaved(saved);
      onClose();
    } catch (err) {
      const x = toApiError(err);
      setFe(x.fieldErrors);
      setError(x.code === "CONFLICT" ? "A product with this code already exists." : userMessage(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog open={open} onClose={onClose} busy={busy} error={error} title={product ? `Edit ${product.code}` : "Add product"} description="Rate changes apply to invoices issued from now on; issued invoices keep their snapshot." submitLabel={product ? "Save" : "Add product"} onSubmit={() => void submit()}>
      <div className={styles.formGrid}>
        <Field label="Code" hint={product ? "The code cannot be changed." : "Apps send this code on each item."} error={fe.code}>
          <TextInput className="mono" value={f.code} disabled={!!product} maxLength={64} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </Field>
        <Field label="Name" error={fe.name}>
          <TextInput value={f.name} maxLength={200} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="HSN/SAC" error={fe.hsnSac}>
          <TextInput className="mono" inputMode="numeric" maxLength={8} value={f.hsnSac} onChange={(e) => setF({ ...f, hsnSac: e.target.value })} />
        </Field>
        <Field label="GST rate (%)" error={fe.gstRateBp}>
          <TextInput inputMode="decimal" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />
        </Field>
      </div>
      <Checkbox label="Active" description="Inactive products are refused on new invoices." checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />
    </FormDialog>
  );
}

export function ProductsPage() {
  const can = useCan();
  const { toast } = useToast();
  const q = useApi((signal) => catalogApi.products({ signal }), []);
  const [edit, setEdit] = useState<{ open: boolean; product: Product | null }>({ open: false, product: null });
  const manage = can("catalog:manage");
  return (
    <PageContainer>
      <PageHeader
        title="Products and GST"
        description="Products that invoices can contain, with HSN/SAC and GST rate."
        actions={
          manage && (
            <Button icon={Plus} onClick={() => setEdit({ open: true, product: null })}>
              Add product
            </Button>
          )
        }
      />
      <DataTable
        caption="Products"
        columns={[
          { id: "code", header: "Code", nowrap: true, cell: (p) => <span className="mono">{p.code}</span> },
          { id: "name", header: "Name", cell: (p) => p.name },
          { id: "hsn", header: "HSN/SAC", cell: (p) => <span className="mono">{p.hsnSac}</span> },
          { id: "rate", header: "GST", align: "end", cell: (p) => formatRateBp(p.gstRateBp) },
          { id: "status", header: "Status", cell: (p) => <Badge tone={p.isActive ? "success" : "neutral"}>{p.isActive ? "Active" : "Inactive"}</Badge> },
          { id: "updated", header: "Updated", nowrap: true, hideBelow: "lg", cell: (p) => formatDate(p.updatedAt) },
          ...(manage
            ? [{ id: "edit", header: <span className="sr-only">Actions</span>, cell: (p: Product) => <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${p.code}`} onClick={() => setEdit({ open: true, product: p })}>Edit</Button> }]
            : []),
        ]}
        rows={q.data?.items}
        rowKey={(p) => p.id}
        loading={q.loading}
        notice={q.error && <ErrorState error={q.error} onRetry={q.reload} />}
        empty="No products yet. Apps cannot be invoiced until their product codes exist here."
      />
      {manage && (
        <ProductDialog
          {...edit}
          onClose={() => setEdit((s) => ({ ...s, open: false }))}
          onSaved={(p) => {
            toast({ tone: "success", title: `${p.code} saved` });
            q.reload();
          }}
        />
      )}
    </PageContainer>
  );
}

// ---------------- Suppliers ----------------

const blankSupplier = {
  legalName: "",
  tradeName: "",
  gstin: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  email: "",
  phone: "",
  website: "",
  msmeNumber: "",
  bankAccountName: "",
  bankAccountNumber: "",
  bankIfsc: "",
  bankName: "",
  bankBranch: "",
  invoiceNotes: "",
  paymentTerms: "",
  paymentDueDays: "0",
  signatoryName: "",
};
type SupplierForm = typeof blankSupplier;
const TEMPLATE_FIELDS = ["website", "msmeNumber", "bankAccountName", "bankAccountNumber", "bankIfsc", "bankName", "bankBranch", "invoiceNotes", "paymentTerms", "signatoryName"] as const;

function supplierForm(s: Supplier): SupplierForm {
  const t = Object.fromEntries(TEMPLATE_FIELDS.map((k) => [k, s[k] ?? ""])) as Record<(typeof TEMPLATE_FIELDS)[number], string>;
  return {
    legalName: s.legalName,
    tradeName: s.tradeName ?? "",
    gstin: s.gstin,
    addressLine1: s.addressLine1,
    addressLine2: s.addressLine2 ?? "",
    city: s.city,
    state: s.state,
    postalCode: s.postalCode,
    email: s.email ?? "",
    phone: s.phone ?? "",
    ...t,
    paymentDueDays: String(s.paymentDueDays ?? 0),
  };
}

const MAX_LEN: Partial<Record<keyof SupplierForm, number>> = {
  legalName: 200,
  tradeName: 200,
  gstin: 15,
  addressLine1: 200,
  addressLine2: 200,
  city: 100,
  state: 100,
  postalCode: 6,
  email: 254,
  phone: 20,
  website: 200,
  msmeNumber: 40,
  bankAccountName: 200,
  bankAccountNumber: 34,
  bankIfsc: 11,
  bankName: 100,
  bankBranch: 100,
  paymentTerms: 100,
  signatoryName: 100,
  invoiceNotes: 1000,
};

function validateSupplierForm(f: SupplierForm): { errors: Record<string, string>; dueDays: number } {
  const e: Record<string, string> = {};
  if (!f.legalName.trim()) e.legalName = "Enter the legal name.";
  if (!/^[0-9A-Z]{15}$/.test(f.gstin.trim().toUpperCase())) e.gstin = "A GSTIN has 15 letters and digits.";
  if (!f.addressLine1.trim()) e.addressLine1 = "Enter the address.";
  if (!f.city.trim()) e.city = "Enter the city.";
  if (!f.state.trim()) e.state = "Enter the state.";
  if (!/^\d{6}$/.test(f.postalCode.trim())) e.postalCode = "6 digits.";
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email address.";
  if (f.bankIfsc.trim() && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.bankIfsc.trim().toUpperCase())) e.bankIfsc = "An IFSC looks like ABCD0123456.";
  if (f.bankAccountNumber.trim() && !/^[0-9A-Za-z]{6,34}$/.test(f.bankAccountNumber.trim())) e.bankAccountNumber = "6 to 34 letters or digits.";
  const dueDays = Number(f.paymentDueDays.trim() || "0");
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365) e.paymentDueDays = "0 to 365 days.";
  return { errors: e, dueDays };
}

function buildSupplierBody(f: SupplierForm, dueDays: number): SupplierInput {
  return {
    legalName: f.legalName.trim(),
    gstin: f.gstin.trim().toUpperCase(),
    addressLine1: f.addressLine1.trim(),
    city: f.city.trim(),
    state: f.state.trim(),
    postalCode: f.postalCode.trim(),
    ...(f.tradeName.trim() && { tradeName: f.tradeName.trim() }),
    ...(f.addressLine2.trim() && { addressLine2: f.addressLine2.trim() }),
    ...(f.email.trim() && { email: f.email.trim() }),
    ...(f.phone.trim() && { phone: f.phone.trim() }),
    // Template fields are always sent so clearing one in the form clears it on the server.
    ...Object.fromEntries(TEMPLATE_FIELDS.map((k) => [k, f[k].trim() || null])),
    bankIfsc: f.bankIfsc.trim().toUpperCase() || null,
    paymentDueDays: dueDays,
  };
}

function SupplierFormFields({
  f,
  setF,
  fe,
  isExisting,
  isDefault,
  makeDefault,
  setMakeDefault,
  readOnly = false,
}: {
  f: SupplierForm;
  setF: (next: SupplierForm) => void;
  fe: Record<string, string>;
  isExisting: boolean;
  isDefault: boolean;
  makeDefault: boolean;
  setMakeDefault: (v: boolean) => void;
  readOnly?: boolean;
}) {
  const input = (k: keyof SupplierForm, label: string, opts: { optional?: boolean; mono?: boolean; span?: boolean; hint?: string; multiline?: boolean; inputMode?: "numeric"; upper?: boolean } = {}) => (
    <Field label={label} optional={opts.optional} hint={opts.hint} error={fe[k]} className={opts.span ? styles.span2 : undefined}>
      {opts.multiline ? (
        <Textarea rows={3} maxLength={MAX_LEN[k]} disabled={readOnly} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      ) : (
        <TextInput
          className={opts.mono ? "mono" : undefined}
          maxLength={MAX_LEN[k]}
          inputMode={opts.inputMode}
          disabled={readOnly}
          value={f[k]}
          onChange={(e) => setF({ ...f, [k]: opts.upper ? e.target.value.toUpperCase() : e.target.value })}
        />
      )}
    </Field>
  );
  const heading = (text: string) => (
    <h3 className={`type-label ${styles.span2}`} style={{ margin: "var(--space-2) 0 0" }}>
      {text}
    </h3>
  );

  return (
    <Stack gap={4}>
      <div className={styles.formGrid}>
        {input("legalName", "Legal name")}
        {input("tradeName", "Trade name", { optional: true })}
        {input("gstin", "GSTIN", { mono: true, upper: true, hint: isExisting ? "The GSTIN of an existing supplier cannot be changed." : "The state code is taken from the GSTIN." })}
        <span />
        {input("addressLine1", "Address line 1", { span: true })}
        {input("addressLine2", "Address line 2", { optional: true, span: true })}
        {input("city", "City")}
        {input("state", "State", { hint: "Must be the GSTIN's state. It decides CGST + SGST or IGST." })}
        {input("postalCode", "PIN code", { inputMode: "numeric" })}
        <span />
        {heading("Contact and registration")}
        {input("email", "Email", { optional: true })}
        {input("phone", "Phone", { optional: true })}
        {input("website", "Website", { optional: true })}
        {input("msmeNumber", "MSME / Udyam number", { optional: true, mono: true })}
        {heading("Bank details")}
        {input("bankAccountName", "Account name", { optional: true })}
        {input("bankAccountNumber", "Account number", { optional: true, mono: true })}
        {input("bankIfsc", "IFSC", { optional: true, mono: true, upper: true })}
        {input("bankName", "Bank", { optional: true })}
        {input("bankBranch", "Branch", { optional: true })}
        <span />
        {heading("Invoice")}
        {input("paymentTerms", "Payment terms", { optional: true, hint: "For example: Net 15. Blank prints Due on receipt." })}
        {input("paymentDueDays", "Days until due", { inputMode: "numeric", hint: "Due date = invoice date + these days." })}
        {input("signatoryName", "Authorized signatory", { optional: true })}
        <span />
        {input("invoiceNotes", "Notes and payment instructions", { optional: true, span: true, multiline: true })}
      </div>
      {!isDefault && !readOnly && (
        <Checkbox label="Make this the default supplier" description="New invoices and reservations use the default supplier." checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
      )}
    </Stack>
  );
}

function SupplierDialogBody({
  initialSupplier,
  allSuppliers,
  onClose,
  onSaved,
  onChanged,
}: {
  initialSupplier: Supplier | null;
  allSuppliers: Supplier[];
  onClose: () => void;
  onSaved: (s: Supplier) => void;
  onChanged: () => void | Promise<unknown>;
}) {
  const [createdId, setCreatedId] = useState<string | null>(initialSupplier?.id ?? null);
  const [fallbackSupplier, setFallbackSupplier] = useState<Supplier | null>(initialSupplier);
  const liveSupplier = (createdId ? allSuppliers.find((s) => s.id === createdId) : null) ?? fallbackSupplier;

  const [tab, setTab] = useState<"details" | "assets">("details");
  const [f, setF] = useState<SupplierForm>(() => (initialSupplier ? supplierForm(initialSupplier) : blankSupplier));
  const [makeDefault, setMakeDefault] = useState(() => !initialSupplier && allSuppliers.length === 0);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const { errors, dueDays } = validateSupplierForm(f);
    setFe(errors);
    if (Object.keys(errors).length) return;
    const body = buildSupplierBody(f, dueDays);
    setBusy(true);
    setError(null);
    try {
      const targetId = liveSupplier?.id;
      const saved = targetId ? await catalogApi.updateSupplier(targetId, body, makeDefault) : await catalogApi.createSupplier(body, makeDefault);
      setFallbackSupplier(saved);
      setCreatedId(saved.id);
      onSaved(saved);
      if (!targetId) {
        setJustCreated(true);
        setTab("assets");
      } else {
        onClose();
      }
    } catch (err) {
      const x = toApiError(err);
      setFe(x.fieldErrors);
      setError(x.code === "GSTIN_INVALID" ? "The GSTIN is not valid." : x.code === "CONFLICT" ? x.message : userMessage(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      size="lg"
      title={liveSupplier ? `Configure ${liveSupplier.legalName}` : "Add supplier"}
      description="Company identity, bank details, and branding assets printed on new invoices. Previously issued invoices keep their snapshot."
      actions={
        tab === "assets" ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button loading={busy} onClick={() => void submit()}>
              {liveSupplier ? "Save changes" : "Save & upload branding"}
            </Button>
          </>
        )
      }
    >
      <Stack gap={4}>
        <Tabs
          label="Supplier configuration"
          value={tab}
          onValueChange={(next) => setTab(next as "details" | "assets")}
          items={[
            {
              id: "details",
              label: "Company & template",
              content: (
                <Stack gap={4}>
                  <SupplierFormFields
                    f={f}
                    setF={setF}
                    fe={fe}
                    isExisting={!!liveSupplier}
                    isDefault={!!liveSupplier?.isDefault}
                    makeDefault={makeDefault}
                    setMakeDefault={setMakeDefault}
                  />
                  {error && (
                    <Alert tone="danger" live>
                      {error}
                    </Alert>
                  )}
                </Stack>
              ),
            },
            {
              id: "assets",
              label: "Logo, stamp & signature",
              content: liveSupplier ? (
                <Stack gap={4}>
                  {justCreated && (
                    <Alert tone="success">
                      Supplier created. You can now upload the company logo, round stamp, and authorized signature, or click Done.
                    </Alert>
                  )}
                  <BrandingAssetsGrid supplier={liveSupplier} onChanged={onChanged} />
                </Stack>
              ) : (
                <Alert tone="info">Save company details first to enable uploading the logo, round company stamp, and authorized signature.</Alert>
              ),
            },
          ]}
        />
      </Stack>
    </Dialog>
  );
}

function SupplierDialog({
  supplier,
  allSuppliers,
  open,
  onClose,
  onSaved,
  onChanged,
}: {
  supplier: Supplier | null;
  allSuppliers: Supplier[];
  open: boolean;
  onClose: () => void;
  onSaved: (s: Supplier) => void;
  onChanged: () => void | Promise<unknown>;
}) {
  if (!open) return null;
  return (
    <SupplierDialogBody
      key={supplier ? supplier.id : "new"}
      initialSupplier={supplier}
      allSuppliers={allSuppliers}
      onClose={onClose}
      onSaved={onSaved}
      onChanged={onChanged}
    />
  );
}

export function SuppliersPage() {
  const can = useCan();
  const { toast } = useToast();
  const q = useApi((signal) => catalogApi.suppliers({ signal }), []);
  const [edit, setEdit] = useState<{ open: boolean; supplier: Supplier | null }>({ open: false, supplier: null });
  const [images, setImages] = useState<{ open: boolean; supplierId: string | null }>({ open: false, supplierId: null });
  const manage = can("catalog:manage");
  const suppliers = q.data?.items ?? [];
  const imagesSupplier = suppliers.find((s) => s.id === images.supplierId) ?? null;
  const hasDefault = suppliers.some((s) => s.isDefault);
  return (
    <PageContainer>
      <PageHeader
        title="Suppliers"
        description="Seller details and branding assets used on invoices."
        actions={
          <Inline gap={2}>
            <Link to="/admin/invoice-template" className={buttonClassName({ variant: "secondary" })}>
              Invoice template
            </Link>
            {manage && (
              <Button icon={Plus} onClick={() => setEdit({ open: true, supplier: null })}>
                Add supplier
              </Button>
            )}
          </Inline>
        }
      />
      {q.data && !hasDefault && <Alert tone="warning">No default supplier is set. Invoices and reservations need one.</Alert>}
      <DataTable
        caption="Suppliers"
        columns={[
          {
            id: "name",
            header: "Legal name",
            cell: (s) => (
              <span className={styles.cellStack}>
                <span className={styles.strong}>{s.legalName}</span>
                {s.tradeName && <span className={styles.cellMeta}>{s.tradeName}</span>}
              </span>
            ),
          },
          { id: "gstin", header: "GSTIN", nowrap: true, cell: (s) => <span className="mono">{s.gstin}</span> },
          { id: "place", header: "Location", hideBelow: "lg", cell: (s) => `${s.city}, ${s.state} (${s.stateCode})` },
          {
            id: "default",
            header: "Default",
            cell: (s) =>
              s.isDefault ? (
                <Badge tone="brand">
                  <Star aria-hidden="true" size={12} /> Default
                </Badge>
              ) : (
                ""
              ),
          },
          ...(manage
            ? [
                {
                  id: "edit",
                  header: <span className="sr-only">Actions</span>,
                  nowrap: true,
                  cell: (s: Supplier) => (
                    <>
                      <Button size="sm" variant="ghost" icon={ImageIcon} aria-label={`Logo, stamp and signature for ${s.legalName}`} onClick={() => setImages({ open: true, supplierId: s.id })}>
                        Images
                      </Button>
                      <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${s.legalName}`} onClick={() => setEdit({ open: true, supplier: s })}>
                        Edit
                      </Button>
                    </>
                  ),
                },
              ]
            : []),
        ]}
        rows={q.data?.items}
        rowKey={(s) => s.id}
        loading={q.loading}
        notice={q.error && <ErrorState error={q.error} onRetry={q.reload} />}
        empty="No suppliers yet."
      />
      {manage && (
        <SupplierDialog
          open={edit.open}
          supplier={edit.supplier}
          allSuppliers={suppliers}
          onClose={() => setEdit((s) => ({ ...s, open: false }))}
          onSaved={(s) => {
            toast({ tone: "success", title: `${s.legalName} saved` });
            q.reload();
          }}
          onChanged={q.reload}
        />
      )}
      {manage && <SupplierBrandingDialog open={images.open} supplier={imagesSupplier} onClose={() => setImages((s) => ({ ...s, open: false }))} onChanged={q.reload} />}
    </PageContainer>
  );
}

function InvoiceTemplateFormCard({
  supplier,
  canManage,
  hasAnySupplier,
  onSaved,
}: {
  supplier: Supplier | null;
  canManage: boolean;
  hasAnySupplier: boolean;
  onSaved: (s: Supplier) => void;
}) {
  const [f, setF] = useState<SupplierForm>(() => (supplier ? supplierForm(supplier) : blankSupplier));
  const [makeDefault, setMakeDefault] = useState(() => !supplier && !hasAnySupplier);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const { errors, dueDays } = validateSupplierForm(f);
    setFe(errors);
    if (Object.keys(errors).length) return;
    const body = buildSupplierBody(f, dueDays);
    setBusy(true);
    setError(null);
    try {
      const saved = supplier ? await catalogApi.updateSupplier(supplier.id, body, makeDefault) : await catalogApi.createSupplier(body, makeDefault);
      onSaved(saved);
    } catch (err) {
      const x = toApiError(err);
      setFe(x.fieldErrors);
      setError(x.code === "GSTIN_INVALID" ? "The GSTIN is not valid." : x.code === "CONFLICT" ? x.message : userMessage(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card padded={false}>
      <CardHeader
        title="Company identity, bank details and invoice terms"
        description={
          supplier
            ? "Changes take effect for invoices issued from now on; issued invoices retain their original snapshot."
            : "Set up your billing company details first, then upload the logo, stamp and signature below."
        }
      />
      <CardBody>
        <form noValidate onSubmit={(ev) => void submit(ev)}>
          <Stack gap={4}>
            <SupplierFormFields
              f={f}
              setF={setF}
              fe={fe}
              isExisting={!!supplier}
              isDefault={!!supplier?.isDefault}
              makeDefault={makeDefault}
              setMakeDefault={setMakeDefault}
              readOnly={!canManage}
            />
            {error && (
              <Alert tone="danger" live>
                {error}
              </Alert>
            )}
            {canManage && (
              <Inline justify="end">
                <Button type="submit" loading={busy}>
                  {supplier ? "Save template settings" : "Create supplier & continue"}
                </Button>
              </Inline>
            )}
          </Stack>
        </form>
      </CardBody>
    </Card>
  );
}

/**
 * Company details shared by every invoice template: identity, registration, bank account,
 * payment terms, notes, and the logo, stamp and signature. Shown on the Invoice templates page.
 */
export function CompanyDetailsPanel({
  supplier,
  hasAnySupplier,
  canManage,
  onSaved,
  onAssetsChanged,
}: {
  supplier: Supplier | null;
  hasAnySupplier: boolean;
  canManage: boolean;
  onSaved: (s: Supplier) => void;
  onAssetsChanged: () => void;
}) {
  return (
    <Stack gap={5}>
      <InvoiceTemplateFormCard
        key={supplier ? `${supplier.id}:${supplier.updatedAt}` : "new"}
        supplier={supplier}
        canManage={canManage}
        hasAnySupplier={hasAnySupplier}
        onSaved={onSaved}
      />
      <Card padded={false}>
        <CardHeader title="Logo, stamp and signature" description="PNG, JPEG or WebP up to 1 MB each. Issued invoices keep the images they were issued with." />
        <CardBody>
          {supplier ? (
            <BrandingAssetsGrid supplier={supplier} disabled={!canManage} onChanged={onAssetsChanged} />
          ) : (
            <Alert tone="info">Save your company details above first, then upload the logo, stamp and signature.</Alert>
          )}
        </CardBody>
      </Card>
    </Stack>
  );
}
