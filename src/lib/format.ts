/**
 * Display formatting (blueprint section 2.2). Indian grouping, rupee sign, Asia/Kolkata.
 * Amounts arrive as decimal strings; they are only converted to numbers for display, never for
 * calculation (the backend computes every amount and tax).
 */

const TZ = "Asia/Kolkata";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("en-IN");
const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: TZ,
});

export function formatMoney(v: string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "–";
  const n = Number(v);
  return Number.isFinite(n) ? inr.format(n) : v;
}

export const isZeroMoney = (v: string | null | undefined) => !v || Number(v) === 0;

export const formatCount = (n: number | null | undefined) => (n === null || n === undefined ? "–" : integer.format(n));

/** "YYYY-MM-DD" (a calendar date, no time zone) to "1 Dec 2026". */
export function formatDate(d: string | null | undefined): string {
  if (!d) return "–";
  const t = Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(t) ? d : dateFmt.format(t);
}

/** ISO timestamp to "1 Dec 2026, 14:05 IST". */
export function formatDateTime(ts: string | null | undefined): string {
  if (!ts) return "–";
  const t = Date.parse(ts);
  return Number.isNaN(t) ? ts : `${dateTimeFmt.format(t)} IST`;
}

/** "2026-12" to "Dec 2026"; "2026-12-01" to "1 Dec 2026". */
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

export function formatPeriod(p: string): string {
  if (/^\d{4}-\d{2}$/.test(p)) return monthFmt.format(Date.parse(`${p}-01T00:00:00Z`));
  return formatDate(p);
}

/** Basis points (1800) to "18%". */
export const formatRateBp = (bp: number) => `${(bp / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;

/** Today's calendar date in India as "YYYY-MM-DD". */
export function todayIst(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** True for a real calendar date written "YYYY-MM-DD" (rejects "2026-02-31"). */
export function isIsoDate(v: string | null | undefined): v is string {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v;
}

/** Whole days from `from` to `to` (both "YYYY-MM-DD"); 0 when they are the same day. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function addDays(isoDate: string, days: number): string {
  const t = new Date(`${isoDate}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** Indian financial year (April to March) containing `isoDate`: { code: "2627", start, end }. */
export function financialYear(isoDate: string) {
  const [y, m] = isoDate.split("-").map(Number) as [number, number];
  const startYear = m >= 4 ? y : y - 1;
  return {
    code: `${String(startYear % 100).padStart(2, "0")}${String((startYear + 1) % 100).padStart(2, "0")}`,
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
  };
}

/** GST state codes (backend GST_STATE_CODES: 01 to 38 and 97). */
export const GST_STATE_CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, "0")), "97"];

export const GST_STATE_NAMES: Readonly<Record<string, string>> = {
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

/** Formats a GST place-of-supply code cleanly, preferring an explicit snapshot state name if present. */
export function formatPlaceOfSupply(code: string | null | undefined, stateName?: string | null): string {
  if (!code) return "–";
  const name = stateName?.trim() || GST_STATE_NAMES[code];
  return name ? `${name} (${code})` : code;
}

/**
 * Every period label between two dates ("YYYY-MM-DD" days or "YYYY-MM" months), so charts show gaps as zero.
 * Capped at 400 days or 121 months as a safety net; callers keep ranges inside those limits
 * (see MAX_DAY_RANGE and MAX_RANGE_DAYS) so no period is ever dropped.
 */
export function periodsBetween(from: string, to: string, groupBy: "day" | "month"): string[] {
  const out: string[] = [];
  if (groupBy === "day") {
    for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  } else {
    let [y, m] = from.split("-").map(Number) as [number, number];
    const end = to.slice(0, 7);
    for (;;) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      if (key > end || out.length > 120) break;
      out.push(key);
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  }
  return out;
}

/** First day of the month that is `back` months before the month of `isoDate`. */
/** Longest range shown day by day (about a quarter). Longer ranges are grouped by month. */
export const MAX_DAY_RANGE = 92;
/** Longest range the revenue screens accept (10 years, within the 121-month period cap). */
export const MAX_RANGE_DAYS = 3652;

export function monthStart(isoDate: string, back = 0): string {
  let [y, m] = isoDate.split("-").map(Number) as [number, number];
  m -= back;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
