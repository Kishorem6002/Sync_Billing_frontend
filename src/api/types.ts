/**
 * Response and request types for /api/admin, written by hand from the backend source. Each block
 * names the file it mirrors. Money is a decimal string in rupees ("1234.50", formatMoney in
 * backend/src/shared/utils/money.ts). Dates are "YYYY-MM-DD"; timestamps are ISO 8601. BigInt
 * ids (audit log) arrive as strings (json replacer in backend/src/api/app.ts).
 */

import type { AdminRole, Permission } from "../auth/roles";

export type Money = string;

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// ---- auth (modules/auth/auth.controller.ts) ----

export interface MeResponse {
  user: { id: string; email: string; name: string; role: AdminRole };
  permissions: Permission[];
  csrfToken: string;
}

// ---- invoices (modules/admin/admin.service.ts, prisma enums) ----

export type InvoiceStatus = "ISSUED" | "CANCELLED";
export type DocumentStatus = "PENDING" | "GENERATED" | "FAILED";
export type PaymentStatus = "PAID" | "UNPAID";

export interface InvoiceListItem {
  id: string;
  number: string;
  isTest?: boolean;
  invoiceDate: string;
  issuedAt: string;
  status: InvoiceStatus;
  documentStatus: DocumentStatus;
  paymentStatus: PaymentStatus;
  total: Money;
  credited: Money;
  /** Integration code, or "ADMIN" for invoices issued from a reservation. */
  source: string;
  sourceTransactionId: string | null;
  customerName: string | null;
}

export interface InvoiceListQuery {
  limit?: number;
  cursor?: string;
  integration?: string;
  status?: InvoiceStatus;
  documentStatus?: DocumentStatus;
  number?: string;
  from?: string;
  to?: string;
}

export interface Address {
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  stateCode: string;
  postalCode: string;
  country: string;
}

/** invoice.service.ts customerSnapshot */
export interface CustomerSnapshot {
  externalCustomerId: string;
  name: string;
  email: string;
  phone: string | null;
  gstin: string | null;
  billingAddress: Address;
  shippingAddress?: Address | null;
}

/** invoice.service.ts supplierSnapshot */
export interface SupplierSnapshot {
  legalName: string;
  tradeName: string | null;
  gstin: string;
  stateCode: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  email: string | null;
  phone: string | null;
  /* Invoice template fields; absent on invoices issued before they existed. */
  website?: string | null;
  msmeNumber?: string | null;
  bank?: { accountName: string | null; accountNumber: string | null; ifsc: string | null; bankName: string | null; branch: string | null } | null;
  invoiceNotes?: string | null;
  paymentTerms?: string | null;
  paymentDueDays?: number;
  signatoryName?: string | null;
}

/** invoice.service.ts payment snapshot (integration and reserved issuance). */
export interface PaymentSnapshot {
  status?: string;
  method?: string;
  transactionReference?: string;
  orderReference?: string | null;
  paidAt?: string;
}

export interface InvoiceLine {
  lineNo: number;
  productCode: string;
  name: string;
  description: string | null;
  hsnSac: string;
  quantity: string;
  unitPrice: Money;
  discount: Money;
  taxable: Money;
  gstRatePercent: string;
  cgst: Money;
  sgst: Money;
  igst: Money;
  total: Money;
  /** Null on lines issued before these fields existed. */
  unit?: string | null;
  billingFrequency?: BillingFrequency | null;
  servicePeriodStart?: string | null;
  servicePeriodEnd?: string | null;
}

export type BillingFrequency = "MONTHLY" | "QUARTERLY" | "ANNUALLY" | "ONE_TIME" | "NONE";

export interface CreditNoteSummary {
  id: string;
  number: string;
  kind: "FULL" | "PARTIAL";
  reason: string;
  noteDate: string;
  documentStatus: DocumentStatus;
  total: Money;
}

export interface InvoiceDetail {
  id: string;
  number: string;
  invoiceDate: string;
  issuedAt: string;
  status: InvoiceStatus;
  documentStatus: DocumentStatus;
  paymentStatus: PaymentStatus;
  source: string;
  sourceTransactionId: string | null;
  supplyType: "INTRA_STATE" | "INTER_STATE";
  placeOfSupply: string;
  amounts: { taxable: Money; cgst: Money; sgst: Money; igst: Money; total: Money; credited: Money };
  customer: CustomerSnapshot;
  supplier: SupplierSnapshot;
  branding: Record<string, unknown>;
  payment: PaymentSnapshot | null;
  pdfSha256: string | null;
  lines: InvoiceLine[];
  creditNotes: CreditNoteSummary[];
}

export interface AuditEntry {
  id: string;
  createdAt: string;
  actorType: "ADMIN" | "INTEGRATION" | "SYSTEM";
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: unknown;
  /** Present in the full audit log only (not in invoice history). */
  requestId?: string | null;
  ip?: string | null;
}

export interface DocumentLink {
  url: string;
  expires_at: string;
}

/** credit-note.service.ts adminCreditSchema */
export type CreditNoteRequest =
  | { kind: "FULL"; reason: string }
  | { kind: "PARTIAL"; reason: string; lines: { line_no: number; taxable_value: Money }[] };

export interface CreditNoteResult {
  creditNote: { id: string; number: string };
  invoiceStatus?: InvoiceStatus;
  replayed: boolean;
}

// ---- analytics (modules/analytics/revenue.service.ts) ----

export interface RevenueFigures {
  count: number;
  taxable: Money;
  cgst: Money;
  sgst: Money;
  igst: Money;
  total: Money;
}

export interface RevenueBlock {
  totals: RevenueFigures;
  byPeriod: (RevenueFigures & { period: string })[];
  bySource: (RevenueFigures & { source: string })[];
}

export interface RevenueSummary {
  from: string;
  to: string;
  groupBy: "day" | "month";
  integration: string | null;
  currency: "INR";
  invoices: RevenueBlock;
  creditNotes: RevenueBlock;
  invoiceStatusCounts: { status: InvoiceStatus; paymentStatus: PaymentStatus; count: number }[];
}

export interface RevenueQuery {
  from: string;
  to: string;
  groupBy?: "day" | "month";
  integration?: string;
}

// ---- operations (admin.service.ts operationalMetrics, listEventsPage, listCallbacksPage) ----

export interface Metrics {
  outbox: { pending: number; oldestPendingSeconds: number | null };
  events: Partial<Record<"ACCEPTED" | "PROCESSING" | "FAILED", number>>;
  callbacks: { failed: number };
  documents: { pending: number; failed: number };
  issuanceLatencySecondsLastHour: { p50: number | null; p95: number | null; n: number } | null;
  /** -1 when the heartbeat store is unavailable. */
  workersAlive: number;
  queues: Record<string, Record<string, number> | null> | null;
}

export type EventStatus = "ACCEPTED" | "PROCESSING" | "COMPLETED" | "FAILED";

export interface IntegrationEvent {
  id: string;
  type: "INVOICE_REQUEST" | "CREDIT_NOTE_REQUEST";
  status: EventStatus;
  idempotencyKey: string;
  sourceTransactionId: string;
  attempts: number;
  errorCode: string | null;
  errorMessage: string | null;
  invoiceId: string | null;
  creditNoteId: string | null;
  createdAt: string;
  completedAt: string | null;
  integration: { code: string };
}

export type CallbackStatus = "PENDING" | "DELIVERED" | "FAILED";

export interface Callback {
  id: string;
  eventId: string;
  eventName: string;
  status: CallbackStatus;
  attempts: number;
  lastStatusCode: number | null;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
  payload: unknown;
  integration: { code: string };
}

export interface CallbackDetail extends Callback {
  integrationId: string;
  updatedAt: string;
  attemptLog: { id: string; attemptNo: number; url: string; statusCode: number | null; error: string | null; durationMs: number; createdAt: string }[];
}

// ---- catalogue (modules/catalog/catalog.service.ts, prisma Product / Supplier) ----

export interface Product {
  id: string;
  code: string;
  name: string;
  hsnSac: string;
  gstRateBp: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  code: string;
  name: string;
  hsnSac: string;
  gstRateBp: number;
  isActive?: boolean;
}

export interface Supplier {
  id: string;
  legalName: string;
  tradeName: string | null;
  gstin: string;
  stateCode: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  email: string | null;
  phone: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  website: string | null;
  msmeNumber: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  bankName: string | null;
  bankBranch: string | null;
  invoiceNotes: string | null;
  paymentTerms: string | null;
  paymentDueDays: number;
  signatoryName: string | null;
  /** Current images (GET /suppliers only; create and update responses omit them). */
  logo?: BrandingAsset | null;
  stamp?: BrandingAsset | null;
  signature?: BrandingAsset | null;
}

export type BrandingAssetKind = "logo" | "stamp" | "signature";

/** branding.service.ts assetSummary */
export interface BrandingAsset {
  id: string;
  kind: "LOGO" | "STAMP" | "SIGNATURE";
  contentType: string;
  sha256: string;
  byteSize: number;
  width: number;
  height: number;
  createdAt: string;
}

/** catalog.service.ts supplierSchema. Optional text fields: null clears, omitted leaves unchanged. */
export interface SupplierInput {
  legalName: string;
  tradeName?: string;
  gstin: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  email?: string;
  phone?: string;
  website?: string | null;
  msmeNumber?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankName?: string | null;
  bankBranch?: string | null;
  invoiceNotes?: string | null;
  paymentTerms?: string | null;
  paymentDueDays?: number;
  signatoryName?: string | null;
}

// ---- series and reservations (invoice-series/*.service.ts, prisma) ----

export interface Reservation {
  id: string;
  seriesId: string;
  startNo: number;
  endNo: number;
  purpose: string;
  status: "OPEN" | "CLOSED";
  createdById: string;
  createdAt: string;
  closedAt: string | null;
}

export interface Series {
  id: string;
  supplierId: string;
  documentType: "INVOICE" | "CREDIT_NOTE";
  fyCode: string;
  fyStart: string;
  fyEnd: string;
  prefix: string;
  padWidth: number;
  nextNumber: number;
  maxNumber: number;
  status: "ACTIVE" | "CLOSED";
  createdAt: string;
  reservations: Reservation[];
}

export type RegisterEntry =
  | { seq: number; number: string; kind: "INVOICE" | "CREDIT_NOTE"; documentId: string; status: string; source: string; date: string; reservationId?: string }
  | { seq: number; number: string; kind: "RESERVED" | "VOIDED"; reservationId: string; note?: string | null }
  | { seq: number; number: string; kind: "UNACCOUNTED" };

export interface RegisterPage {
  series: Omit<Series, "reservations">;
  entries: RegisterEntry[];
  /** Last seq of this page, to pass as `after`. */
  nextCursor: string | null;
}

export interface ReservationRequest {
  fyCode?: string;
  supplierId?: string;
  startNo: number;
  endNo: number;
  purpose: string;
}

/** invoice-request.schema.ts customerSchema / itemSchema (snake_case on the wire). */
export interface AddressRequest {
  address_line_1: string;
  address_line_2?: string;
  city: string;
  state: string;
  state_code: string;
  postal_code: string;
  country: string;
}

export type RequestBillingFrequency = "monthly" | "quarterly" | "annually" | "one_time" | "none";

export interface ReservedInvoiceRequest {
  customer: {
    external_customer_id: string;
    name: string;
    email: string;
    phone?: string;
    gstin?: string | null;
    billing_address: AddressRequest;
    shipping_address?: AddressRequest;
  };
  items: {
    product_code: string;
    name: string;
    description?: string;
    quantity: string;
    unit_price: Money;
    discount?: Money;
    unit?: string;
    billing_frequency?: RequestBillingFrequency;
    service_period?: { start: string; end: string };
  }[];
  payment?: { method: string; transaction_reference: string; paid_at: string };
}

// ---- integrations (modules/integrations/*) ----

export type IntegrationStatus = "PENDING" | "ACTIVE" | "DISABLED";

/** Integration permissions (backend/src/shared/config/constants.ts PERMISSIONS). */
export const INTEGRATION_PERMISSIONS = ["invoices:create", "invoices:read", "credit_notes:create"] as const;

export interface Branding {
  displayName?: string;
  logoUrl?: string;
  accentColor?: string;
  supportEmail?: string;
  supportPhone?: string;
  defaultLineDescription?: string;
  emailSenderName?: string;
  emailReplyTo?: string;
}

export interface ApiKeySummary {
  keyId: string;
  status: "ACTIVE" | "REVOKED";
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface Integration {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: IntegrationStatus;
  /** Null when the app was registered before any supplier existed; it then issues as the default supplier. */
  supplierId: string | null;
  callbackUrl: string | null;
  permissions: string[];
  branding: Branding;
  rateLimitPerMin: number | null;
  createdAt: string;
  updatedAt: string;
  apiKeys: ApiKeySummary[];
}

export interface CreateIntegrationRequest {
  code: string;
  name: string;
  description?: string;
  supplierId?: string;
  callbackUrl: string;
  permissions: string[];
  branding?: Branding;
}

export interface UpdateIntegrationRequest {
  name?: string;
  description?: string | null;
  callbackUrl?: string;
  permissions?: string[];
  branding?: Branding;
}

export interface CreatedIntegration {
  integration: Integration;
  credentials: { keyId: string; apiSecret: string; webhookSecret: string };
}

// ---- users (modules/auth/auth.service.ts) ----

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  status: "ACTIVE" | "DISABLED";
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CreateUserRequest {
  email: string;
  name: string;
  role: AdminRole;
  password: string;
}

/** First-admin setup and "add administrator": no role field (the server assigns ADMIN). */
export interface AdminAccountRequest {
  email: string;
  name: string;
  password: string;
}

// ---- invoice templates (modules/catalog/invoice-template.service.ts, templates/template-design.ts) ----

export type TemplateKey = "classic" | "modern" | "corporate" | "elegant" | "bold";
export type InvoiceTemplateKey = TemplateKey;
export type FontKey = "helvetica" | "verdana" | "trebuchet" | "georgia" | "palatino" | "times";
export type SectionOrderKey = "details" | "parties" | "items" | "summary";

export interface DesignSections {
  logo: boolean;
  shipTo: boolean;
  hsn: boolean;
  amountInWords: boolean;
  notes: boolean;
  bankDetails: boolean;
  paymentDetails: boolean;
  stamp: boolean;
  signature: boolean;
}

/** Every option is a closed choice or a #RRGGBB colour; the server maps them to CSS. */
export interface DesignOptions {
  primaryColor: string;
  secondaryColor: string;
  fontFamily: FontKey;
  fontSize: "small" | "medium" | "large";
  headerLayout: "logo-left" | "logo-right" | "centered" | "banner";
  logoSize: "small" | "medium" | "large";
  titleSize: "medium" | "large" | "xlarge";
  titleColor: "primary" | "dark";
  titleCase: "upper" | "title";
  detailsStyle: "boxes" | "list" | "bar";
  partiesStyle: "boxed" | "open" | "cards";
  tableHeader: "filled" | "tinted" | "underline" | "outline";
  tableRows: "lines" | "striped" | "plain";
  borderStyle: "solid" | "dashed" | "none";
  corners: "square" | "rounded";
  divider: "thin" | "thick" | "double" | "none";
  totalsStyle: "plain" | "boxed" | "filled";
  density: "compact" | "comfortable";
  sections: DesignSections;
  footerText: string;
  footerStyle: "line" | "band" | "plain";
  footerAlign: "split" | "center";
  sectionOrder?: SectionOrderKey[];
  stampSize?: "small" | "medium" | "large";
  signatureSize?: "small" | "medium" | "large";
  signPlacement?: "right" | "split" | "left";
  companyAlign?: "left" | "center" | "right";
  titleText?: string;
  gstDisplay?: "columns" | "combined";
  pageBackground?: "white" | "warm" | "cool";
}

export type DesignPatch = Partial<Omit<DesignOptions, "sections">> & { sections?: Partial<DesignSections> };

export interface BuiltInTemplate {
  key: TemplateKey;
  name: string;
  description: string;
  defaults: DesignOptions;
  /** Saved customisation over the defaults (equal to defaults when not customised). */
  options: DesignOptions;
  customized: boolean;
  protected: boolean;
  updatedAt: string | null;
}
export type InvoiceTemplate = BuiltInTemplate;

export interface CustomTemplate {
  id: string;
  name: string;
  baseKey: TemplateKey;
  options: DesignOptions;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateGalleryResponse {
  defaultKey: TemplateKey;
  defaultCustomId: string | null;
  templates: BuiltInTemplate[];
  customTemplates: CustomTemplate[];
}
export type InvoiceTemplateList = TemplateGalleryResponse;

export type PreviewScenario = "intra" | "inter" | "long";

export interface TemplatePreviewResponse {
  /** The exact HTML the PDF renderer prints (sample customer and lines). */
  html: string;
  sampleCompany: boolean;
  /** Images shown as placeholders because none is uploaded. */
  placeholders: Array<"logo" | "stamp" | "signature">;
  design: { key: TemplateKey; version: 1; options: DesignOptions };
}
export type InvoiceTemplatePreview = TemplatePreviewResponse;

// ---- test-invoice purge (development/staging only; modules/invoices/test-purge.service.ts) ----

export type TestPurgeStatus = { available: true; pending: boolean } | { available: false; reason: string };

export type TestPurgeResult =
  | { status: "PURGED"; invoiceNumber: string; creditNotes: number; objectsDeleted: number; objectsAlreadyAbsent: number }
  | { status: "ALREADY_PURGED"; invoiceNumber: string };

export interface BulkTestPurgeResult {
  purged: number;
  alreadyPurged: number;
  objectsDeleted: number;
  failed: Array<{ id: string; reason: string }>;
}
