import { STATUS_MAP, type StatusDomain } from "../../lib/status";
import { Badge } from "./Badge";

export function StatusBadge({ domain, value }: { domain: StatusDomain; value: string }) {
  const [tone, label] = STATUS_MAP[domain]?.[value] ?? ["neutral", value];
  return <Badge tone={tone}>{label}</Badge>;
}

/** Invoice status including the derived "Part credited" (issued with a credited amount). */
export function InvoiceStatusBadge({ status, credited }: { status: string; credited: string }) {
  const value = status === "ISSUED" && Number(credited) > 0 ? "PART_CREDITED" : status;
  return <StatusBadge domain="invoice" value={value} />;
}

export function RoleBadge({ role }: { role: string }) {
  return <Badge dot={false}>{role === "ADMIN" ? "Admin" : role === "FINANCE" ? "Finance" : role}</Badge>;
}
