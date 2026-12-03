import type { AxiosRequestConfig } from "axios";
import { get, http, send, setCsrfToken, withIdempotency, type SessionPayload } from "./client";
import { toApiError } from "./errors";
import type {
  AdminAccountRequest,
  AdminUser,
  AuditEntry,
  Callback,
  CallbackDetail,
  CreatedIntegration,
  CreateIntegrationRequest,
  CreateUserRequest,
  CreditNoteRequest,
  CreditNoteResult,
  DocumentLink,
  EventStatus,
  CallbackStatus,
  Integration,
  IntegrationEvent,
  InvoiceDetail,
  InvoiceListItem,
  InvoiceListQuery,
  MeResponse,
  Metrics,
  Page,
  Product,
  ProductInput,
  RegisterPage,
  Reservation,
  ReservationRequest,
  ReservedInvoiceRequest,
  RevenueQuery,
  RevenueSummary,
  Series,
  Supplier,
  SupplierInput,
  BrandingAsset,
  BrandingAssetKind,
  CustomTemplate,
  DesignPatch,
  InvoiceTemplate,
  InvoiceTemplateKey,
  InvoiceTemplateList,
  InvoiceTemplatePreview,
  PreviewScenario,
  TestPurgeResult,
  TestPurgeStatus,
  UpdateIntegrationRequest,
} from "./types";

/**
 * One function per backend route (backend/src/api/routes/admin.routes.ts). Nothing here exists
 * that the backend does not serve. `signal` lets screens abort requests they no longer need.
 */

type Opts = { signal?: AbortSignal };
const cfg = (o?: Opts, params?: object): AxiosRequestConfig => ({ signal: o?.signal, params });

/** Drops empty filters so the strict backend query schemas never see "" values. */
const clean = <T extends object>(q: T) =>
  Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Partial<T>;

// ---- auth ----
export const authApi = {
  async login(email: string, password: string): Promise<SessionPayload> {
    const r = await send<SessionPayload>("post", "/auth/login", { email, password });
    setCsrfToken(r.csrfToken);
    return r;
  },
  /** Revokes the session server side. Always resolves: local sign-out must happen regardless. */
  async logout(): Promise<void> {
    try {
      await http.post("/auth/logout");
    } catch (e) {
      // 401/403 here means there was nothing (valid) to revoke; network failures are reported
      // to the caller through the return path only as a console note, never as a blocker.
      if (import.meta.env.DEV) console.warn("logout:", toApiError(e).code);
    } finally {
      setCsrfToken(null);
    }
  },
  /** Public: whether first-administrator setup is open. Returns only the boolean. */
  setupStatus: (o?: Opts) => get<{ needsSetup: boolean }>("/auth/setup-status", cfg(o)),
  /** Public, once: creates the first administrator. Starts no session. */
  setup: (body: AdminAccountRequest) => send<{ user: SessionPayload["user"] }>("post", "/auth/setup", body),
  /** Public sign-up: creates a new administrator account and starts a session. */
  async register(body: AdminAccountRequest): Promise<SessionPayload> {
    const r = await send<SessionPayload>("post", "/auth/register", body);
    setCsrfToken(r.csrfToken);
    return r;
  },
  async me(o?: Opts): Promise<MeResponse> {
    const r = await get<MeResponse>("/me", cfg(o));
    setCsrfToken(r.csrfToken);
    return r;
  },
};

// ---- invoices and documents ----
export const invoicesApi = {
  list: (q: InvoiceListQuery, o?: Opts) => get<Page<InvoiceListItem>>("/invoices", cfg(o, clean(q))),
  get: (id: string, o?: Opts) => get<InvoiceDetail>(`/invoices/${id}`, cfg(o)),
  history: (id: string, limit = 100, o?: Opts) => get<{ items: AuditEntry[] }>(`/invoices/${id}/history`, cfg(o, { limit })),
  cancel: (id: string, reason: string, idempotencyKey: string) =>
    send<CreditNoteResult>("post", `/invoices/${id}/cancel`, { reason }, withIdempotency(idempotencyKey)),
  credit: (id: string, body: CreditNoteRequest, idempotencyKey: string) =>
    send<CreditNoteResult>("post", `/invoices/${id}/credit-notes`, body, withIdempotency(idempotencyKey)),
  /** Each call is audited server side and returns a short-lived link. Request only on demand. */
  invoiceDocument: (id: string) => get<DocumentLink>(`/invoices/${id}/document`),
  creditNoteDocument: (id: string) => get<DocumentLink>(`/credit-notes/${id}/document`),
  regenerate: (documentId: string) => send<{ queued: true }>("post", `/documents/${documentId}/regenerate`),
  /** Development/staging only (404 elsewhere): whether test-invoice purge is active in this environment. */
  testPurgeEnvironment: (o?: Opts) => get<{ enabled: boolean }>("/invoices/test-purge/environment", cfg(o)),
  /** Development/staging only (404 elsewhere): whether this invoice can be purged as test data. */
  testPurgeStatus: (id: string, o?: Opts) => get<TestPurgeStatus>(`/invoices/${id}/test-purge`, cfg(o)),
  /** Development/staging only: permanently deletes a database-marked test invoice and its PDFs. */
  purgeTest: (id: string) => send<TestPurgeResult>("delete", `/invoices/${id}`),
  /** Development/staging only: bulk-deletes eligible test invoices and their PDFs. */
  purgeTestBulk: (ids: string[]) => send<import("./types").BulkTestPurgeResult>("post", "/invoices/test-purge/bulk", { ids }),
};

// ---- analytics ----
export const analyticsApi = {
  revenue: (q: RevenueQuery, o?: Opts) => get<RevenueSummary>("/analytics/revenue", cfg(o, clean(q))),
};

// ---- operations ----
export const operationsApi = {
  metrics: (o?: Opts) => get<Metrics>("/metrics", cfg(o)),
  events: (q: { limit?: number; cursor?: string; status?: EventStatus; integration?: string }, o?: Opts) =>
    get<Page<IntegrationEvent>>("/events", cfg(o, clean(q))),
  replayEvent: (id: string, reason: string) => send<{ queued: true }>("post", `/events/${id}/replay`, { reason }),
  callbacks: (q: { limit?: number; cursor?: string; status?: CallbackStatus; integration?: string }, o?: Opts) =>
    get<Page<Callback>>("/callbacks", cfg(o, clean(q))),
  callback: (id: string, o?: Opts) => get<CallbackDetail>(`/callbacks/${id}`, cfg(o)),
  replayCallback: (id: string, reason: string) => send<{ queued: true }>("post", `/callbacks/${id}/replay`, { reason }),
  audit: (q: { limit?: number; before?: string; entityType?: string; entityId?: string }, o?: Opts) =>
    get<Page<AuditEntry>>("/audit", cfg(o, clean(q))),
};

// ---- catalogue ----
export const catalogApi = {
  products: (o?: Opts) => get<{ items: Product[] }>("/products", cfg(o)),
  createProduct: (body: ProductInput) => send<Product>("post", "/products", body),
  updateProduct: (id: string, body: Partial<Omit<ProductInput, "code">>) => send<Product>("patch", `/products/${id}`, body),
  suppliers: (o?: Opts) => get<{ items: Supplier[] }>("/suppliers", cfg(o)),
  createSupplier: (body: SupplierInput, makeDefault: boolean) =>
    send<Supplier>("post", "/suppliers", body, makeDefault ? { params: { default: "true" } } : undefined),
  updateSupplier: (id: string, body: SupplierInput, makeDefault: boolean) =>
    send<Supplier>("put", `/suppliers/${id}`, body, makeDefault ? { params: { default: "true" } } : undefined),
  /** Current logo / stamp / signature bytes, for the settings preview. */
  supplierAsset: (id: string, kind: BrandingAssetKind, o?: Opts) => get<Blob>(`/suppliers/${id}/assets/${kind}`, { ...cfg(o), responseType: "blob" }),
  /** Raw image upload; the server validates type, size and content. */
  uploadSupplierAsset: (id: string, kind: BrandingAssetKind, file: File, contentType?: string) =>
    send<BrandingAsset>("put", `/suppliers/${id}/assets/${kind}`, file, {
      headers: { "Content-Type": contentType || file.type || "application/octet-stream" },
    }),
  removeSupplierAsset: (id: string, kind: BrandingAssetKind) => send<{ removed: boolean }>("post", `/suppliers/${id}/assets/${kind}/remove`),
  /** Template gallery for one supplier: default template and saved customisations. */
  invoiceTemplates: (supplierId: string, o?: Opts) => get<InvoiceTemplateList>(`/suppliers/${supplierId}/invoice-templates`, cfg(o)),
  saveInvoiceTemplate: (supplierId: string, key: InvoiceTemplateKey, options: DesignPatch) =>
    send<Pick<InvoiceTemplate, "key" | "options" | "customized" | "updatedAt">>("put", `/suppliers/${supplierId}/invoice-templates/${key}`, { options }),
  resetInvoiceTemplate: (supplierId: string, key: InvoiceTemplateKey) =>
    send<Pick<InvoiceTemplate, "key" | "options" | "customized" | "updatedAt">>("post", `/suppliers/${supplierId}/invoice-templates/${key}/reset`),
  setDefaultInvoiceTemplate: (supplierId: string, key: InvoiceTemplateKey) =>
    send<{ defaultKey: InvoiceTemplateKey; defaultCustomId: null }>("post", `/suppliers/${supplierId}/invoice-templates/${key}/default`),
  createCustomTemplate: (supplierId: string, body: { name: string; baseKey: InvoiceTemplateKey; options: DesignPatch; makeDefault?: boolean }) =>
    send<CustomTemplate>("post", `/suppliers/${supplierId}/invoice-templates/custom`, body),
  updateCustomTemplate: (supplierId: string, templateId: string, body: { name?: string; options?: DesignPatch; resetToDefaults?: boolean }) =>
    send<CustomTemplate>("patch", `/suppliers/${supplierId}/invoice-templates/custom/${templateId}`, body),
  deleteCustomTemplate: (supplierId: string, templateId: string) =>
    send<{ deleted: boolean }>("delete", `/suppliers/${supplierId}/invoice-templates/custom/${templateId}`),
  setDefaultCustomTemplate: (supplierId: string, templateId: string) =>
    send<{ defaultKey: InvoiceTemplateKey; defaultCustomId: string }>("post", `/suppliers/${supplierId}/invoice-templates/custom/${templateId}/default`),
  duplicateTemplate: (supplierId: string, body: { baseKey?: InvoiceTemplateKey; customId?: string; name?: string; makeDefault?: boolean }) =>
    send<CustomTemplate>("post", `/suppliers/${supplierId}/invoice-templates/duplicate`, body),
  /** Renders the design with the PDF template; read-only, so any catalogue reader may call it. */
  previewInvoiceTemplate: (body: { supplierId: string | null; key: InvoiceTemplateKey; options: DesignPatch; scenario: PreviewScenario }, o?: Opts) =>
    send<InvoiceTemplatePreview>("post", "/invoice-templates/preview", body, o?.signal ? { signal: o.signal } : undefined),
};

// ---- series and reservations ----
export const seriesApi = {
  list: (o?: Opts) => get<{ items: Series[] }>("/series", cfg(o)),
  register: (id: string, after = 0, limit = 100, o?: Opts) => get<RegisterPage>(`/series/${id}/register`, cfg(o, { after, limit })),
  reserve: (body: ReservationRequest) => send<Reservation>("post", "/reservations", body),
  useReservation: (id: string, body: ReservedInvoiceRequest, idempotencyKey: string) =>
    send<{ id: string; number: string; replayed: boolean }>("post", `/reservations/${id}/use`, body, withIdempotency(idempotencyKey)),
  voidNumbers: (id: string, body: { seqs?: number[]; note: string }) => send<{ voided: number[] }>("post", `/reservations/${id}/void`, body),
};

// ---- integrations ----
export const integrationsApi = {
  list: (o?: Opts) => get<{ items: Integration[] }>("/integrations", cfg(o)),
  get: (id: string, o?: Opts) => get<Integration>(`/integrations/${id}`, cfg(o)),
  create: (body: CreateIntegrationRequest) => send<CreatedIntegration>("post", "/integrations", body),
  update: (id: string, body: UpdateIntegrationRequest) => send<Integration>("patch", `/integrations/${id}`, body),
  setStatus: (id: string, status: "ACTIVE" | "DISABLED") => send<Integration>("post", `/integrations/${id}/status`, { status }),
  rotateKey: (id: string, overlapHours?: number) =>
    send<{ keyId: string; apiSecret: string; previousKeysExpireAt: string }>(
      "post",
      `/integrations/${id}/keys/rotate`,
      overlapHours === undefined ? {} : { overlapHours },
    ),
  revokeKey: (id: string, keyId: string) => send<void>("post", `/integrations/${id}/keys/${encodeURIComponent(keyId)}/revoke`),
  rotateWebhookSecret: (id: string) => send<{ webhookSecret: string }>("post", `/integrations/${id}/webhook-secret/rotate`),
};

// ---- users ----
export const usersApi = {
  list: (o?: Opts) => get<{ items: AdminUser[] }>("/users", cfg(o)),
  create: (body: CreateUserRequest) => send<Omit<AdminUser, "lastLoginAt">>("post", "/users", body),
  /** Adds an administrator (role fixed to ADMIN server side). Login-page and dashboard flows. */
  createAdmin: (body: AdminAccountRequest) => send<Omit<AdminUser, "lastLoginAt">>("post", "/auth/admins", body),
  setStatus: (id: string, status: "ACTIVE" | "DISABLED") => send<void>("post", `/users/${id}/status`, { status }),
  setRole: (id: string, role: AdminUser["role"]) => send<{ changed: boolean }>("post", `/users/${id}/role`, { role }),
};
