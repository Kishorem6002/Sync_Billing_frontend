import { Check, Copy } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { formatCount } from "../../lib/format";
import { Skeleton } from "../feedback/Skeleton";
import { Button } from "../ui/Button";
import styles from "./Data.module.css";

// ---- Stat card ----

export interface StatCardProps {
  label: string;
  value: ReactNode;
  footnote?: ReactNode;
  loading?: boolean;
  /** Values for the official sparkline (oldest first). */
  trend?: number[];
  /** Accessible summary of the trend, for example "Invoiced per day, 1 to 30 Nov". */
  trendLabel?: string;
}

/** Official stat card: 14px label, 28px / 700 value, 12px footnote, optional 44px sparkline. */
export function StatCard({ label, value, footnote, loading, trend, trendLabel }: StatCardProps) {
  return (
    <div className={styles.stat}>
      <p className={styles.statLabel}>{label}</p>
      {loading ? <Skeleton height="2rem" width="60%" /> : <p className={cx(styles.statValue, "num")}>{value}</p>}
      {footnote && !loading && <p className={styles.statFoot}>{footnote}</p>}
      {trend && trend.length > 1 && !loading && <Sparkline values={trend} label={trendLabel ?? `${label} trend`} />}
    </div>
  );
}

/** Official sparkline: 1.75px brand-600 line over an 18% fading area. Decorative values are summarised in the label. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const id = useId();
  const w = 200;
  const h = 44;
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - ((v - min) / span) * (h - 4)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg className={styles.spark} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={label}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--brand-600)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--brand-600)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="var(--brand-600)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

// ---- Bar chart ----

export interface BarSeries {
  label: string;
  /** "primary": brand-600 (invoices). "secondary": ink-400 (credit notes). Blueprint section 2.2. */
  tone: "primary" | "secondary";
  values: number[];
}

/**
 * Grouped bars from inline SVG (no chart library). The same numbers are always available as a
 * table next to it (the caller renders it), so the chart is marked as an image with a summary.
 */
export function BarChart({ categories, series, label, format }: { categories: string[]; series: BarSeries[]; label: string; format: (n: number) => string }) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const groupW = 100 / Math.max(categories.length, 1);
  const barW = (groupW * 0.7) / series.length;
  return (
    <figure className={styles.chart}>
      <svg viewBox="0 0 100 50" preserveAspectRatio="none" className={styles.chartSvg} role="img" aria-label={label}>
        <line x1="0" x2="100" y1="49.75" y2="49.75" stroke="var(--ink-200)" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
        {categories.map((c, ci) =>
          series.map((s, si) => {
            const v = s.values[ci] ?? 0;
            const hgt = (v / max) * 48;
            return (
              <rect
                key={`${c}-${s.label}`}
                x={ci * groupW + groupW * 0.15 + si * barW}
                y={49.5 - hgt}
                width={Math.max(barW - 0.4, 0.2)}
                height={hgt}
                rx="0.4"
                fill={s.tone === "primary" ? "var(--brand-600)" : "var(--ink-400)"}
              >
                <title>{`${c}, ${s.label}: ${format(v)}`}</title>
              </rect>
            );
          }),
        )}
      </svg>
      <div className={styles.axis} aria-hidden="true">
        {categories.map((c, i) => (
          <span key={c} style={{ visibility: categories.length > 12 && i % Math.ceil(categories.length / 6) ? "hidden" : undefined }}>
            {c}
          </span>
        ))}
      </div>
      <figcaption className={styles.legend}>
        {series.map((s) => (
          <span key={s.label} className={styles.legendItem}>
            <span className={cx(styles.swatch, s.tone === "secondary" && styles.swatchSecondary)} aria-hidden="true" />
            {s.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

// ---- Key / value list ----

export function KeyValueList({ items }: { items: { label: string; value: ReactNode; hidden?: boolean }[] }) {
  return (
    <dl className={styles.kv}>
      {items
        .filter((i) => !i.hidden)
        .map((i) => (
          <div key={i.label} className={styles.kvRow}>
            <dt>{i.label}</dt>
            <dd>{i.value}</dd>
          </div>
        ))}
    </dl>
  );
}

// ---- Copy ----

/** Copies `value` and confirms with a tick for 2 seconds. */
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      className={styles.copy}
      aria-label={done ? "Copied" : label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => setDone(true));
      }}
    >
      {done ? <Check aria-hidden="true" strokeWidth={2} /> : <Copy aria-hidden="true" strokeWidth={2} />}
      <span className="sr-only" aria-live="polite">
        {done ? "Copied" : ""}
      </span>
    </button>
  );
}

/** Mono value with a copy button (ids, transaction references, secrets). */
export function CopyField({ value, label }: { value: string; label: string }) {
  return (
    <span className={styles.copyField}>
      <span className={cx("mono", styles.copyValue)}>{value}</span>
      <CopyButton value={value} label={`Copy ${label}`} />
    </span>
  );
}

// ---- Load more ----

export function LoadMore({ shown, hasMore, loading, onLoadMore, noun = "rows" }: { shown: number; hasMore: boolean; loading: boolean; onLoadMore: () => void; noun?: string }) {
  return (
    <>
      <span aria-live="polite">
        Showing {formatCount(shown)} {noun}
        {hasMore ? "" : ", that is all"}
      </span>
      {hasMore && (
        <Button variant="secondary" size="sm" loading={loading} onClick={onLoadMore}>
          Load more
        </Button>
      )}
    </>
  );
}
