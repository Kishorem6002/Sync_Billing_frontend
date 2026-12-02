import { useEffect, useRef, type ComponentPropsWithRef, type ReactNode, type Ref } from "react";
import { cx } from "../../lib/cx";
import styles from "./Checkbox.module.css";

export interface CheckboxProps extends Omit<ComponentPropsWithRef<"input">, "type"> {
  /** Visible label. Omit only when the checkbox has an aria-label (for example a table row). */
  label?: ReactNode;
  description?: ReactNode;
  /** Mixed state, for "select all" when some rows are selected. */
  indeterminate?: boolean;
  invalid?: boolean;
}

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T }).current = value;
}

/** Official checkbox: native input, so Space toggles it and screen readers announce its state. */
export function Checkbox({ label, description, indeterminate = false, invalid, className, ref, disabled, ...rest }: CheckboxProps) {
  const inner = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inner.current) inner.current.indeterminate = indeterminate;
  }, [indeterminate]);

  const input = (
    <input
      type="checkbox"
      ref={(el) => {
        inner.current = el;
        assignRef(ref, el);
      }}
      className={cx(styles.box, !label && className)}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      {...rest}
    />
  );

  if (!label) return input;
  return (
    <label className={cx(styles.row, className)} data-disabled={disabled || undefined}>
      {input}
      <span className={styles.text}>
        <span>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
    </label>
  );
}
