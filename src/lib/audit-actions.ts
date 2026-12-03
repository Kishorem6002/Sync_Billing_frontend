import {
  Ban,
  CircleX,
  Download,
  FileCheck,
  FileX,
  KeyRound,
  LogIn,
  LogOut,
  Receipt,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  Bookmark,
  Package,
  Plug,
  UserCog,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

/**
 * Sentences for audit actions (blueprint 5.14). Taken from the action names the backend writes.
 * Unknown actions are shown as their raw code, never hidden.
 */
const ACTIONS: Record<string, [string, LucideIcon]> = {
  INVOICE_ISSUED: ["Invoice issued", Receipt],
  INVOICE_CANCELLED: ["Invoice cancelled", CircleX],
  TEST_INVOICE_PURGE_REQUESTED: ["Test invoice deletion started", FileX],
  TEST_INVOICE_PURGE_STORAGE_FAILED: ["Test invoice PDF deletion failed", FileX],
  TEST_INVOICE_PURGED: ["Test invoice deleted", FileX],
  INVOICE_CANCEL_REJECTED: ["Cancellation rejected", Ban],
  CREDIT_NOTE_ISSUED: ["Credit note issued", ReceiptText],
  CREDIT_NOTE_REJECTED: ["Credit note rejected", Ban],
  DOCUMENT_DOWNLOAD_LINK_ISSUED: ["PDF download link issued", Download],
  DOCUMENT_GENERATED: ["PDF generated", FileCheck],
  DOCUMENT_FAILED: ["PDF generation failed", FileX],
  DOCUMENT_REGENERATION_REQUESTED: ["PDF regeneration requested", RefreshCw],
  LOGIN_SUCCEEDED: ["Signed in", LogIn],
  LOGIN_FAILED: ["Sign-in failed", ShieldAlert],
  LOGIN_LOCKED: ["Account locked after failed sign-ins", ShieldAlert],
  LOGOUT: ["Signed out", LogOut],
  ACCESS_DENIED: ["Access denied", ShieldAlert],
  ADMIN_REFRESH_TOKEN_REUSE_DETECTED: ["Session token reuse detected", ShieldAlert],
  ADMIN_REFRESH_TOKEN_GRACE_REUSE: ["Session token reused within grace period", KeyRound],
  ADMIN_PASSWORD_RESET: ["Password reset by operator", KeyRound],
  ADMIN_USER_SEEDED: ["Initial administrator created", KeyRound],
  RESERVATION_AUTO_VOIDED: ["Reserved numbers voided at year end", Ban],
  EVENT_FAILED: ["Event failed", CircleX],
  EVENT_REPLAYED: ["Event replay requested", RefreshCw],
  CALLBACK_REPLAYED: ["Callback replay requested", RefreshCw],
  RESERVATION_CREATED: ["Invoice numbers reserved", Bookmark],
  RESERVED_NUMBER_USED: ["Invoice issued on a reserved number", Receipt],
  RESERVED_NUMBERS_VOIDED: ["Reserved numbers voided", Ban],
  PRODUCT_CREATED: ["Product added", Package],
  PRODUCT_UPDATED: ["Product updated", Package],
  INTEGRATION_CREATED: ["App registered", Plug],
  INTEGRATION_UPDATED: ["App updated", Plug],
  INTEGRATION_KEY_ROTATED: ["API key rotated", KeyRound],
  INTEGRATION_KEY_REVOKED: ["API key revoked", KeyRound],
  INTEGRATION_WEBHOOK_SECRET_ROTATED: ["Webhook secret rotated", KeyRound],
  ADMIN_USER_CREATED: ["User added", UserPlus],
  ADMIN_USER_ROLE_CHANGED: ["User role changed", UserCog],
  ADMIN_USER_DISABLED: ["User disabled", Ban],
  ADMIN_USER_ENABLED: ["User enabled", UserCog],
  INTEGRATION_ACTIVATED: ["App activated", Plug],
  INTEGRATION_DISABLED: ["App disabled", Ban],
  SUPPLIER_CREATED: ["Supplier added", Package],
  SUPPLIER_UPDATED: ["Supplier updated", Package],
  SUPPLIER_ASSET_UPDATED: ["Invoice image uploaded", Package],
  SUPPLIER_ASSET_REMOVED: ["Invoice image removed", Package],
  INVOICE_TEMPLATE_SAVED: ["Invoice template customised", Package],
  INVOICE_TEMPLATE_RESET: ["Invoice template reset", Package],
  INVOICE_TEMPLATE_DEFAULT_SET: ["Default invoice template changed", Package],
  INVOICE_TEMPLATE_CREATED: ["Custom invoice template created", Package],
  INVOICE_TEMPLATE_UPDATED: ["Custom invoice template updated", Package],
  INVOICE_TEMPLATE_DELETED: ["Custom invoice template deleted", Package],
};

export function describeAction(action: string): { text: string; icon: LucideIcon | null } {
  const hit = ACTIONS[action];
  return hit ? { text: hit[0], icon: hit[1] } : { text: action, icon: null };
}

export function actorLabel(actorType: string, actorId: string | null, names?: Map<string, string>): string {
  if (actorType === "SYSTEM") return "System";
  if (actorType === "INTEGRATION") return actorId ? `App ${actorId}` : "Connected app";
  if (actorType === "ADMIN") return (actorId && names?.get(actorId)) || "Administrator";
  return actorType;
}
