import type { Supplier, SupplierInput } from "../../api/types";

export const GST_STATE_NAMES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (Before Division)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
};

const GSTIN_STRUCTURE_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const blankSupplier = {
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

export type SupplierForm = typeof blankSupplier;

export const TEMPLATE_FIELDS = [
  "website",
  "msmeNumber",
  "bankAccountName",
  "bankAccountNumber",
  "bankIfsc",
  "bankName",
  "bankBranch",
  "invoiceNotes",
  "paymentTerms",
  "signatoryName",
] as const;

export const SUPPLIER_MAX_LEN: Partial<Record<keyof SupplierForm, number>> = {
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

export function supplierFormFromSupplier(s: Supplier): SupplierForm {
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

function gstinCheckDigit(gstin: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GSTIN_CHARSET.indexOf(gstin[i]!) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARSET[(36 - (sum % 36)) % 36]!;
}

export function validateGstinField(raw: string): string | undefined {
  const gstin = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[0-9A-Z]{15}$/.test(gstin)) return "A GSTIN has 15 letters and digits.";
  const code = gstin.slice(0, 2);
  if (!GST_STATE_NAMES[code]) return `Unknown GST state code "${code}" in first 2 digits.`;
  if (!GSTIN_STRUCTURE_RE.test(gstin)) return "Invalid GSTIN format (chars 1-2 digits, 3-7 letters, 8-11 digits, 12 letter, 13 entity, 14 Z, 15 check).";
  const expected = gstinCheckDigit(gstin);
  if (gstin[14] !== expected) return `Invalid GSTIN check digit (15th character should be "${expected}").`;
  return undefined;
}

export function formatSupplierErrorsSummary(errors: Record<string, string>): string {
  const entries = Object.entries(errors);
  if (!entries.length) return "Check the highlighted fields above.";
  return entries.map(([, msg]) => msg).join(" ");
}

export function validateSupplierForm(f: SupplierForm): { errors: Record<string, string>; dueDays: number } {
  const e: Record<string, string> = {};
  if (!f.legalName.trim()) e.legalName = "Enter the legal name.";
  const gstinErr = validateGstinField(f.gstin);
  if (gstinErr) e.gstin = gstinErr;
  if (!f.addressLine1.trim()) e.addressLine1 = "Enter the address.";
  if (!f.city.trim()) e.city = "Enter the city.";
  if (!f.state.trim()) e.state = "Enter the state.";
  if (!/^\d{6}$/.test(f.postalCode.replace(/\s+/g, ""))) e.postalCode = "PIN code must be 6 digits.";
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email address.";
  const ifsc = f.bankIfsc.replace(/\s+/g, "").toUpperCase();
  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    e.bankIfsc = "IFSC must be 11 characters: 4 letters, 0, then 6 branch chars (e.g. SBIN0000752).";
  }
  const acct = f.bankAccountNumber.replace(/\s+/g, "");
  if (acct && !/^[0-9A-Za-z]{6,34}$/.test(acct)) {
    e.bankAccountNumber = "Bank account number must be 6 to 34 letters or digits (no dashes).";
  }
  const dueDays = Number(f.paymentDueDays.trim() || "0");
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365) e.paymentDueDays = "0 to 365 days.";
  return { errors: e, dueDays };
}

export function buildSupplierBody(f: SupplierForm, dueDays: number): SupplierInput {
  const cleanAcct = f.bankAccountNumber.replace(/\s+/g, "");
  const cleanIfsc = f.bankIfsc.replace(/\s+/g, "").toUpperCase();
  return {
    legalName: f.legalName.trim(),
    gstin: f.gstin.replace(/\s+/g, "").toUpperCase(),
    addressLine1: f.addressLine1.trim(),
    city: f.city.trim(),
    state: f.state.trim(),
    postalCode: f.postalCode.replace(/\s+/g, ""),
    ...(f.tradeName.trim() && { tradeName: f.tradeName.trim() }),
    ...(f.addressLine2.trim() && { addressLine2: f.addressLine2.trim() }),
    ...(f.email.trim() && { email: f.email.trim() }),
    ...(f.phone.trim() && { phone: f.phone.trim() }),
    // Template fields are always sent so clearing one in the form clears it on the server.
    ...Object.fromEntries(TEMPLATE_FIELDS.map((k) => [k, f[k].trim() || null])),
    bankAccountNumber: cleanAcct || null,
    bankIfsc: cleanIfsc || null,
    paymentDueDays: dueDays,
  };
}
