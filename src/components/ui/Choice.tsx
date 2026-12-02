import { cx } from "../../lib/cx";
import styles from "./Choice.module.css";

export interface ChoiceOption<V extends string> {
  value: V;
  label: string;
  count?: number;
}

/**
 * Official segmented control: ink-50 track, the pressed segment raised on surface. A radio
 * group, so arrow keys move between options (native radio inputs give that for free).
 */
export function Segmented<V extends string>({ label, options, value, onChange, name }: { label: string; options: ChoiceOption<V>[]; value: V; onChange: (v: V) => void; name: string }) {
  return (
    <fieldset className={styles.segmented}>
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <label key={o.value} className={cx(styles.segment, o.value === value && styles.segmentOn)}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className={styles.radio} />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Official filter chips: 32px pills; the pressed chip is brand-50 with a brand ring. Toggle
 * buttons with aria-pressed, one active value at a time (`undefined` = all).
 */
export function FilterChips<V extends string>({ label, options, value, onChange, allLabel = "All" }: { label: string; options: ChoiceOption<V>[]; value: V | undefined; onChange: (v: V | undefined) => void; allLabel?: string | null }) {
  return (
    <div role="group" aria-label={label} className={styles.chips}>
      {allLabel !== null && (
        <button type="button" aria-pressed={value === undefined} className={styles.chip} onClick={() => onChange(undefined)}>
          {allLabel}
        </button>
      )}
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} className={styles.chip} onClick={() => onChange(o.value === value && allLabel !== null ? undefined : o.value)}>
          {o.label}
          {o.count !== undefined && <span className={styles.count}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
