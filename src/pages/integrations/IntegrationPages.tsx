import { ArrowLeft, KeyRound, Plus, Power, RefreshCw, Webhook } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { integrationsApi, operationsApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import { INTEGRATION_PERMISSIONS, type Branding, type Integration } from "../../api/types";
import { useCan } from "../../auth/session-context";
import { CopyButton, KeyValueList } from "../../components/data/Data";
import { DataTable } from "../../components/data/DataTable";
import { Alert } from "../../components/feedback/Alert";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { Dialog } from "../../components/feedback/Dialog";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonText } from "../../components/feedback/Skeleton";
import { useToast } from "../../components/feedback/toast-context";
import { Inline, Stack } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { Checkbox } from "../../components/ui/Checkbox";
import { Field } from "../../components/ui/Field";
import { TextInput, Textarea } from "../../components/ui/Input";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Tabs } from "../../components/ui/Tabs";
import { formatCount, formatDate, formatDateTime } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import styles from "../pages.module.css";

const PERMISSION_LABEL: Record<string, string> = {
  "invoices:create": "Create invoices",
  "invoices:read": "Read its invoices",
  "credit_notes:create": "Create credit notes",
};

interface SecretItem {
  label: string;
  value: string;
  hint?: string;
}

interface SecretsBundle {
  title: string;
  values: SecretItem[];
  envBlock?: { title: string; content: string };
}

function publicApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
  return configured || window.location.origin;
}

/** A secret shown once, with copy. */
function Secret({ label, value, hint }: SecretItem) {
  return (
    <div className={styles.secret}>
      <span className={styles.toolbarLabel}>{label}</span>
      {hint && <span className={styles.cellMeta}>{hint}</span>}
      <span className={styles.secretValue}>
        <span>{value}</span>
        <CopyButton value={value} label={`Copy ${label}`} />
      </span>
    </div>
  );
}

/** Shows freshly issued secrets; cannot be closed until the admin confirms they copied them. */
function SecretsDialog({ bundle, onClose }: { bundle: SecretsBundle | null; onClose: () => void }) {
  const [ack, setAck] = useState(false);
  useEffect(() => setAck(false), [bundle]);
  return (
    <Dialog
      open={!!bundle}
      onClose={() => ack && onClose()}
      dismissible={false}
      size="lg"
      title={bundle?.title ?? ""}
      actions={
        <Button disabled={!ack} onClick={onClose}>
          Done
        </Button>
      }
    >
      <Stack gap={4}>
        <Alert tone="warning">Copy these now. They are not shown again. Share them with the app's developers through a secure channel.</Alert>
        {bundle?.values.map((s) => <Secret key={s.label} {...s} />)}
        {bundle?.envBlock && (
          <div className={styles.secret}>
            <span className={styles.secretValue}>
              <span className={styles.toolbarLabel}>{bundle.envBlock.title}</span>
              <CopyButton value={bundle.envBlock.content} label={`Copy ${bundle.envBlock.title}`} />
            </span>
            <pre className={styles.pre}>{bundle.envBlock.content}</pre>
          </div>
        )}
        <Checkbox label="I have copied and stored these values" checked={ack} onChange={(e) => setAck(e.target.checked)} />
      </Stack>
    </Dialog>
  );
}

interface BrandingFieldsState {
  displayName: string;
  accentColor: string;
  emailSenderName: string;
  emailReplyTo: string;
}

const emptyBrandingFields = (b?: Branding): BrandingFieldsState => ({
  displayName: b?.displayName ?? "",
  accentColor: b?.accentColor ?? "",
  emailSenderName: b?.emailSenderName ?? "",
  emailReplyTo: b?.emailReplyTo ?? "",
});

function validateCallbackUrlField(raw: string): string | undefined {
  const cb = raw.trim();
  if (!cb) return "Enter the callback URL.";
  let url: URL;
  try {
    url = new URL(cb);
  } catch {
    return "Enter a valid URL starting with https:// (for example https://your-app.example.com/webhook).";
  }
  const host = url.hostname.toLowerCase();
  const isDevLocalhost = import.meta.env.DEV && url.protocol === "http:" && host === "localhost";
  const isPrivateInternal = url.protocol === "http:" && host.endsWith(".railway.internal");
  if (url.protocol !== "https:" && !isPrivateInternal && !isDevLocalhost) {
    return "Callback URL must start with https:// (plain http:// is blocked outside local development/private network).";
  }
  if (url.username || url.password || url.hash) return "Callback URL must not contain credentials or a # fragment.";
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(url.hostname) || url.hostname.startsWith("[")) {
    return "Callback URL must use a domain name, not an IP address.";
  }
  return undefined;
}

function validateBrandingFields(b: BrandingFieldsState, errors: Record<string, string>) {
  if (b.accentColor.trim() && !/^#[0-9a-fA-F]{6}$/.test(b.accentColor.trim())) errors["branding.accentColor"] = "Use 6-digit hex, e.g. #0e9f6e.";
  if (b.emailReplyTo.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.emailReplyTo.trim())) errors["branding.emailReplyTo"] = "Enter a valid email address.";
}

function buildBrandingPayload(b: BrandingFieldsState, base: Branding = {}): Branding {
  const next: Branding = { ...base };
  const setOrDelete = (k: keyof BrandingFieldsState) => {
    const val = b[k].trim();
    if (val) next[k] = val;
    else delete next[k];
  };
  setOrDelete("displayName");
  setOrDelete("accentColor");
  setOrDelete("emailSenderName");
  setOrDelete("emailReplyTo");
  return next;
}

function BrandingInputs({
  values,
  errors,
  disabled,
  showEmailFields = true,
  onChange,
}: {
  values: BrandingFieldsState;
  errors: Record<string, string>;
  disabled?: boolean;
  /** False on the Add form, which asks only for the essentials; the app's settings still offer them. */
  showEmailFields?: boolean;
  onChange: (patch: Partial<BrandingFieldsState>) => void;
}) {
  return (
    <>
      <Field label="Display name on invoices" optional error={errors["branding.displayName"]}>
        <TextInput disabled={disabled} maxLength={100} value={values.displayName} onChange={(e) => onChange({ displayName: e.target.value })} />
      </Field>
      <Field label="Accent color" optional hint="6-digit hex, e.g. #0e9f6e" error={errors["branding.accentColor"]}>
        <TextInput disabled={disabled} className="mono" maxLength={7} placeholder="#0e9f6e" value={values.accentColor} onChange={(e) => onChange({ accentColor: e.target.value })} />
      </Field>
      {showEmailFields && (
        <>
          <Field label="Email sender name" optional error={errors["branding.emailSenderName"]}>
            <TextInput disabled={disabled} maxLength={100} value={values.emailSenderName} onChange={(e) => onChange({ emailSenderName: e.target.value })} />
          </Field>
          <Field label="Email reply-to" optional error={errors["branding.emailReplyTo"]}>
            <TextInput disabled={disabled} type="email" value={values.emailReplyTo} onChange={(e) => onChange({ emailReplyTo: e.target.value })} />
          </Field>
        </>
      )}
    </>
  );
}

// ---------------- Create ----------------

function CreateIntegrationDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (i: Integration, bundle: SecretsBundle) => void }) {
  const [f, setF] = useState({ code: "", name: "", description: "", callbackUrl: "", ...emptyBrandingFields() });
  const [perms, setPerms] = useState<string[]>(["invoices:create", "invoices:read"]);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF({ code: "", name: "", description: "", callbackUrl: "", ...emptyBrandingFields() });
    setPerms(["invoices:create", "invoices:read"]);
    setFe({});
    setError(null);
  }, [open]);

  async function submit() {
    const e: Record<string, string> = {};
    if (!/^[A-Z][A-Z0-9_]{1,31}$/.test(f.code)) e.code = "2 to 32 capitals, digits or underscores, starting with a letter.";
    if (!f.name.trim()) e.name = "Enter the integration name.";
    const cb = f.callbackUrl.trim();
    const cbErr = validateCallbackUrlField(cb);
    if (cbErr) e.callbackUrl = cbErr;
    validateBrandingFields(f, e);
    if (!perms.length) e.permissions = "Choose at least one permission.";
    setFe(e);
    if (Object.keys(e).length) return;
    const branding = buildBrandingPayload(f);
    setBusy(true);
    setError(null);
    try {
      const r = await integrationsApi.create({
        code: f.code,
        name: f.name.trim(),
        permissions: perms,
        callbackUrl: cb,
        ...(f.description.trim() && { description: f.description.trim() }),
        ...(Object.keys(branding).length && { branding }),
      });
      onClose();
      onCreated(r.integration, {
        title: "Credentials generated",
        values: [
          { label: "API key ID", value: r.credentials.keyId, hint: "Public. Sent with every request." },
          { label: "API secret", value: r.credentials.apiSecret, hint: "Signs requests. Never leaves your backend." },
          { label: "Webhook secret", value: r.credentials.webhookSecret, hint: `Lets ${r.integration.name} verify callbacks came from Sync Billing.` },
        ],
        envBlock: {
          title: `${r.integration.name} backend secrets`,
          content: [
            `SYNC_BILLING_BASE_URL=${publicApiBaseUrl()}`,
            `SYNC_BILLING_KEY_ID=${r.credentials.keyId}`,
            `SYNC_BILLING_SECRET=${r.credentials.apiSecret}`,
            `SYNC_BILLING_WEBHOOK_SECRET=${r.credentials.webhookSecret}`,
          ].join("\n"),
        },
      });
    } catch (err) {
      const x = toApiError(err);
      setFe(x.fieldErrors);
      setError(x.code === "CONFLICT" ? "An integration with this code already exists." : userMessage(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      size="lg"
      title="Register an integration"
      description="The integration starts as Pending and activates automatically as soon as your app sends its first valid signed request."
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Register integration
          </Button>
        </>
      }
    >
      <Stack gap={4}>
        <div className={styles.formGrid}>
          <Field label="Code" hint="2 to 32 uppercase letters, digits or underscores. Cannot be changed later." error={fe.code}>
            <TextInput className="mono" maxLength={32} placeholder="MY_APP_PROD" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
          </Field>
          <Field label="Name" error={fe.name}>
            <TextInput maxLength={100} placeholder="My Application" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Callback URL" hint="Where Sync Billing posts signed results." error={fe.callbackUrl} className={styles.span2}>
            <TextInput type="url" placeholder="https://your-app.example.com/api/webhooks/billing" value={f.callbackUrl} onChange={(e) => setF({ ...f, callbackUrl: e.target.value })} />
          </Field>
          <Field label="Description" optional className={styles.span2}>
            <Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Field>
          <BrandingInputs values={f} errors={fe} showEmailFields={false} onChange={(patch) => setF({ ...f, ...patch })} />
        </div>
        <fieldset className={styles.column} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={styles.strong}>Permissions</legend>
          {INTEGRATION_PERMISSIONS.map((p) => (
            <Checkbox key={p} label={PERMISSION_LABEL[p] ?? p} checked={perms.includes(p)} onChange={(e) => setPerms((list) => (e.target.checked ? [...list, p] : list.filter((x) => x !== p)))} />
          ))}
          {fe.permissions && <Alert tone="danger">{fe.permissions}</Alert>}
        </fieldset>
        {error && (
          <Alert tone="danger" live>
            {error}
          </Alert>
        )}
      </Stack>
    </Dialog>
  );
}

// ---------------- List ----------------

export function IntegrationsPage() {
  const can = useCan();
  const { toast } = useToast();
  const q = useApi((signal) => integrationsApi.list({ signal }), []);
  const [createOpen, setCreateOpen] = useState(false);
  const [secrets, setSecrets] = useState<SecretsBundle | null>(null);
  const manage = can("integrations:manage");

  return (
    <PageContainer>
      <PageHeader
        title="Integrations"
        description="Integrations that send billing events, with their API keys and webhook secrets."
        actions={
          manage && (
            <Button icon={Plus} onClick={() => setCreateOpen(true)}>
              Add integration
            </Button>
          )
        }
      />
      <DataTable
        caption="Integrations"
        columns={[
          {
            id: "integration",
            header: "Integration",
            cell: (i) => (
              <span className={styles.person}>
                <span className={styles.avatar} aria-hidden="true">
                  {i.code.slice(0, 2)}
                </span>
                <span className={styles.cellStack}>
                  <Link to={`/admin/integrations/${i.id}`} className={styles.link}>
                    {i.name}
                  </Link>
                  <span className={`${styles.cellMeta} mono`}>{i.code}</span>
                </span>
              </span>
            ),
          },
          { id: "status", header: "Status", cell: (i) => <StatusBadge domain="integration" value={i.status} /> },
          { id: "keys", header: "Active keys", align: "end", cell: (i) => formatCount(i.apiKeys.filter((k) => k.status === "ACTIVE").length) },
          { id: "created", header: "Created", nowrap: true, hideBelow: "sm", cell: (i) => formatDate(i.createdAt) },
        ]}
        rows={q.data?.items}
        rowKey={(i) => i.id}
        loading={q.loading}
        notice={q.error && <ErrorState error={q.error} onRetry={q.reload} />}
        empty="No integrations registered yet."
      />
      {manage && (
        <>
          <CreateIntegrationDialog
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            onCreated={(i, bundle) => {
              toast({ tone: "success", title: `${i.name} registered` });
              setSecrets(bundle);
              q.reload();
            }}
          />
          <SecretsDialog bundle={secrets} onClose={() => setSecrets(null)} />
        </>
      )}
    </PageContainer>
  );
}

// ---------------- Detail ----------------

function OverviewForm({ i, onSaved }: { i: Integration; onSaved: () => void }) {
  const can = useCan();
  const { toast } = useToast();
  const [f, setF] = useState({ name: i.name, description: i.description ?? "", callbackUrl: i.callbackUrl ?? "", ...emptyBrandingFields(i.branding) });
  const [perms, setPerms] = useState<string[]>(i.permissions);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const manage = can("integrations:manage");

  async function save() {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Enter the app name.";
    const cb = f.callbackUrl.trim();
    const cbErr = validateCallbackUrlField(cb);
    if (cbErr) e.callbackUrl = cbErr;
    validateBrandingFields(f, e);
    if (!perms.length) e.permissions = "Choose at least one permission.";
    setFe(e);
    if (Object.keys(e).length) return;
    const branding = buildBrandingPayload(f, i.branding);
    setBusy(true);
    setError(null);
    try {
      await integrationsApi.update(i.id, {
        name: f.name.trim(),
        description: f.description.trim() || null,
        callbackUrl: cb,
        permissions: perms,
        branding,
      });
      toast({ tone: "success", title: "Changes saved" });
      onSaved();
    } catch (err) {
      const x = toApiError(err);
      setFe(x.fieldErrors);
      setError(userMessage(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap={4}>
      <div className={styles.formGrid}>
        <Field label="Name" error={fe.name}>
          <TextInput disabled={!manage} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Callback URL" error={fe.callbackUrl}>
          <TextInput disabled={!manage} type="url" value={f.callbackUrl} onChange={(e) => setF({ ...f, callbackUrl: e.target.value })} />
        </Field>
        <Field label="Description" optional className={styles.span2}>
          <Textarea disabled={!manage} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <BrandingInputs values={f} errors={fe} disabled={!manage} onChange={(patch) => setF({ ...f, ...patch })} />
      </div>
      <fieldset className={styles.column} style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className={styles.strong}>Permissions</legend>
        {INTEGRATION_PERMISSIONS.map((p) => (
          <Checkbox key={p} disabled={!manage} label={PERMISSION_LABEL[p] ?? p} checked={perms.includes(p)} onChange={(e) => setPerms((list) => (e.target.checked ? [...list, p] : list.filter((x) => x !== p)))} />
        ))}
        {fe.permissions && <Alert tone="danger">{fe.permissions}</Alert>}
      </fieldset>
      {error && (
        <Alert tone="danger" live>
          {error}
        </Alert>
      )}
      {manage && (
        <Inline justify="end">
          <Button loading={busy} onClick={() => void save()}>
            Save changes
          </Button>
        </Inline>
      )}
    </Stack>
  );
}

export function IntegrationDetailPage() {
  const { id = "" } = useParams();
  const can = useCan();
  const { toast } = useToast();
  const q = useApi((signal) => integrationsApi.get(id, { signal }), [id]);
  const code = q.data?.code;
  const events = useApi((signal) => operationsApi.events({ integration: code, limit: 20 }, { signal }), [code], !!code);
  const [confirm, setConfirm] = useState<null | "status" | "rotate" | "webhook" | { revoke: string }>(null);
  const [overlap, setOverlap] = useState("24");
  const [secrets, setSecrets] = useState<SecretsBundle | null>(null);
  const manage = can("integrations:manage");

  const back = (
    <Link to="/admin/integrations" className={styles.link}>
      <ArrowLeft aria-hidden="true" size={14} /> Integrations
    </Link>
  );
  if (q.error && !q.data)
    return (
      <PageContainer>
        {back}
        {q.error.code === "NOT_FOUND" ? (
          <Card>
            <EmptyState art={Webhook} tone="neutral" framed={false} headingLevel={1} title="This integration does not exist" />
          </Card>
        ) : (
          <ErrorState error={q.error} onRetry={q.reload} />
        )}
      </PageContainer>
    );
  const i = q.data;
  if (!i)
    return (
      <PageContainer>
        {back}
        <h1 className="type-title">Integration</h1>
        <SkeletonText lines={6} />
      </PageContainer>
    );

  const activate = i.status !== "ACTIVE";

  return (
    <PageContainer>
      {back}
      <PageHeader
        title={
          <Inline gap={3} align="center">
            {i.name} <StatusBadge domain="integration" value={i.status} />
          </Inline>
        }
        description={
          <>
            <span className="mono">{i.code}</span> · registered {formatDate(i.createdAt)}
          </>
        }
        actions={
          manage && (
            <Button variant={activate ? "primary" : "secondary"} icon={Power} onClick={() => setConfirm("status")}>
              {activate ? "Activate" : "Disable"}
            </Button>
          )
        }
      />
      <Card padded={false}>
        <CardBody>
          <Tabs
            label="App settings"
            defaultValue="overview"
            items={[
              { id: "overview", label: "Overview", content: <OverviewForm key={i.updatedAt} i={i} onSaved={q.reload} /> },
              {
                id: "keys",
                label: "API keys",
                count: i.apiKeys.length,
                content: (
                  <Stack gap={4}>
                    {manage && (
                      <Inline gap={3} align="end">
                        <label className={styles.toolbarField}>
                          <span className={styles.toolbarLabel}>Old keys keep working for (hours)</span>
                          <TextInput compact inputMode="numeric" value={overlap} onChange={(e) => setOverlap(e.target.value)} style={{ width: "8rem" }} />
                        </label>
                        <Button variant="secondary" size="sm" icon={KeyRound} onClick={() => setConfirm("rotate")}>
                          Rotate key
                        </Button>
                      </Inline>
                    )}
                    <DataTable
                      flush
                      caption="API keys"
                      columns={[
                        { id: "key", header: "Key ID", nowrap: true, cell: (k) => <span className="mono">{k.keyId}</span> },
                        {
                          id: "status",
                          header: "Status",
                          cell: (k) => (k.status === "ACTIVE" && k.expiresAt ? <Badge tone="warning">Expires {formatDate(k.expiresAt)}</Badge> : <StatusBadge domain="apiKey" value={k.status} />),
                        },
                        { id: "expires", header: "Expires", nowrap: true, cell: (k) => (k.expiresAt ? formatDateTime(k.expiresAt) : "Never") },
                        { id: "used", header: "Last used", nowrap: true, cell: (k) => (k.lastUsedAt ? formatDateTime(k.lastUsedAt) : "Never") },
                        { id: "created", header: "Created", nowrap: true, hideBelow: "lg", cell: (k) => formatDate(k.createdAt) },
                        ...(manage
                          ? [
                            {
                              id: "act",
                              header: <span className="sr-only">Actions</span>,
                              cell: (k: Integration["apiKeys"][number]) =>
                                k.status === "ACTIVE" ? (
                                  <Button size="sm" variant="ghost" onClick={() => setConfirm({ revoke: k.keyId })}>
                                    Revoke
                                  </Button>
                                ) : (
                                  ""
                                ),
                            },
                          ]
                          : []),
                      ]}
                      rows={i.apiKeys}
                      rowKey={(k) => k.keyId}
                      empty="No keys."
                    />
                  </Stack>
                ),
              },
              {
                id: "webhook",
                label: "Webhook",
                content: (
                  <Stack gap={4}>
                    <KeyValueList items={[{ label: "Callback URL", value: i.callbackUrl ? <span className="mono">{i.callbackUrl}</span> : "Not set" }]} />
                    <p className="type-meta">Callbacks are signed with the webhook secret. Rotating it invalidates the old secret immediately.</p>
                    {manage && (
                      <div>
                        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => setConfirm("webhook")}>
                          Rotate webhook secret
                        </Button>
                      </div>
                    )}
                  </Stack>
                ),
              },
              {
                id: "activity",
                label: "Activity",
                content: (
                  <DataTable
                    flush
                    caption="Recent events from this app"
                    columns={[
                      { id: "time", header: "Received", nowrap: true, cell: (e) => formatDateTime(e.createdAt) },
                      { id: "type", header: "Type", cell: (e) => (e.type === "INVOICE_REQUEST" ? "Invoice request" : "Credit note request") },
                      { id: "tx", header: "Transaction", cell: (e) => <span className="mono">{e.sourceTransactionId}</span> },
                      { id: "status", header: "Status", cell: (e) => <StatusBadge domain="event" value={e.status} /> },
                    ]}
                    rows={events.data?.items}
                    rowKey={(e) => e.id}
                    loading={events.loading}
                    notice={events.error && <ErrorState error={events.error} onRetry={events.reload} />}
                    empty="No events from this app yet."
                    footer={
                      <Link to={`/admin/operations?tab=events&integration=${encodeURIComponent(i.code)}`} className={styles.link}>
                        All events and callbacks
                      </Link>
                    }
                  />
                ),
              },
            ]}
          />
        </CardBody>
      </Card>

      {manage && (
        <>
          <ConfirmDialog
            open={confirm === "status"}
            onClose={() => setConfirm(null)}
            tone={activate ? "default" : "danger"}
            title={activate ? `Activate ${i.name}?` : `Disable ${i.name}?`}
            description={activate ? "The app can send billing events once active." : "The app's requests are refused until it is activated again. Issued invoices are not affected."}
            confirmLabel={activate ? "Activate" : "Disable"}
            onConfirm={async () => {
              await integrationsApi.setStatus(i.id, activate ? "ACTIVE" : "DISABLED");
              toast({ tone: "success", title: activate ? "App activated" : "App disabled" });
              q.reload();
            }}
          />
          <ConfirmDialog
            open={confirm === "rotate"}
            onClose={() => setConfirm(null)}
            title="Rotate the API key?"
            description={`A new key is issued. Existing keys keep working for ${overlap || 0} hours, then expire.`}
            confirmLabel="Rotate key"
            onConfirm={async () => {
              const h = Number(overlap);
              if (!Number.isInteger(h) || h < 0 || h > 720) throw new Error("Overlap must be a whole number of hours from 0 to 720.");
              const r = await integrationsApi.rotateKey(i.id, h);
              setSecrets({ title: "New API key", values: [{ label: "Key ID", value: r.keyId }, { label: "API secret", value: r.apiSecret }] });
              q.reload();
            }}
          />
          <ConfirmDialog
            open={confirm === "webhook"}
            onClose={() => setConfirm(null)}
            tone="danger"
            title="Rotate the webhook secret?"
            description="The old secret stops working at once. The app must switch to the new one to verify callbacks."
            confirmLabel="Rotate secret"
            onConfirm={async () => {
              const r = await integrationsApi.rotateWebhookSecret(i.id);
              setSecrets({ title: "New webhook secret", values: [{ label: "Webhook secret", value: r.webhookSecret }] });
              q.reload();
            }}
          />
          <ConfirmDialog
            open={typeof confirm === "object" && confirm !== null}
            onClose={() => setConfirm(null)}
            tone="danger"
            title="Revoke this key?"
            description={typeof confirm === "object" && confirm ? `Key ${confirm.revoke} stops working immediately. This cannot be undone.` : undefined}
            confirmLabel="Revoke key"
            onConfirm={async () => {
              if (typeof confirm !== "object" || !confirm) return;
              await integrationsApi.revokeKey(i.id, confirm.revoke);
              toast({ tone: "success", title: "Key revoked" });
              q.reload();
            }}
          />
          <SecretsDialog bundle={secrets} onClose={() => setSecrets(null)} />
        </>
      )}
    </PageContainer>
  );
}
