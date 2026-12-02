import type { BadgeTone } from "../components/ui/Badge";

/**
 * The single map from domain values to badge tone and label (blueprint section 2.3). Screens
 * never pick status colours themselves. Unknown values render as their raw text, never hidden.
 */
export const STATUS_MAP: Record<string, Record<string, [BadgeTone, string]>> = {
  invoice: { ISSUED: ["success", "Issued"], CANCELLED: ["danger", "Cancelled"], PART_CREDITED: ["warning", "Part credited"] },
  payment: { PAID: ["success", "Paid"], UNPAID: ["warning", "Unpaid"] },
  document: { GENERATED: ["neutral", "PDF ready"], PENDING: ["brand", "Generating"], FAILED: ["danger", "PDF failed"] },
  register: {
    INVOICE: ["neutral", "Invoice"],
    CREDIT_NOTE: ["brand", "Credit note"],
    RESERVED: ["warning", "Reserved"],
    VOIDED: ["neutral", "Voided"],
    UNACCOUNTED: ["danger", "Unaccounted"],
  },
  reservation: { OPEN: ["brand", "Open"], CLOSED: ["neutral", "Closed"] },
  series: { ACTIVE: ["success", "Active"], CLOSED: ["neutral", "Closed"] },
  integration: { PENDING: ["warning", "Pending"], ACTIVE: ["success", "Active"], DISABLED: ["neutral", "Disabled"] },
  apiKey: { ACTIVE: ["success", "Active"], REVOKED: ["neutral", "Revoked"] },
  user: { ACTIVE: ["success", "Active"], DISABLED: ["neutral", "Disabled"] },
  event: { ACCEPTED: ["neutral", "Accepted"], PROCESSING: ["brand", "Processing"], COMPLETED: ["success", "Completed"], FAILED: ["danger", "Failed"] },
  callback: { PENDING: ["neutral", "Pending"], DELIVERED: ["success", "Delivered"], FAILED: ["danger", "Failed"] },
  creditKind: { FULL: ["neutral", "Full"], PARTIAL: ["neutral", "Partial"] },
};

export type StatusDomain = keyof typeof STATUS_MAP;

export function statusLabel(domain: StatusDomain, value: string): string {
  return STATUS_MAP[domain]?.[value]?.[1] ?? value;
}

