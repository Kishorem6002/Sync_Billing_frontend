import { CircleExclamationPoint } from "lucide-react";
import { useId, useMemo, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { FieldContext } from "./field-context";
import styles from "./Field.module.css";

export interface LabelProps extends ComponentPropsWithRef<"label"> {
  /** Shows the official "Optional" marker. Required fields carry no marker. */
  optional?: boolean;
}

/** Official form label: 14px / 600 / ink-900. */
export function Label({ optional, className, children, ...rest }: LabelProps) {
  return (
    <label className={cx(styles.label, className)} {...rest}>
      {children}
      {optional && <span className={styles.optional}> (optional)</span>}
    </label>
  );
}

export interface FieldProps {
  label: ReactNode;
  /** The control: TextInput, Textarea or Select. It picks up id and ARIA wiring automatically. */
  children: ReactNode;
  hint?: ReactNode;
  /** Error message. Sets aria-invalid on the control and links the message to it. */
  error?: ReactNode;
  optional?: boolean;
  required?: boolean;
  /** Use when the control needs a specific id (for example to focus the first error). */
  id?: string;
  className?: string;
}

/** Label, control, hint and error with ids and aria-describedby wired for screen readers. */
export function Field({ label, children, hint, error, optional, required = false, id, className }: FieldProps) {
  const auto = useId();
  const controlId = id ?? `${auto}-control`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const invalid = Boolean(error);
  const value = useMemo(() => ({ controlId, hintId, errorId, invalid, required }), [controlId, hintId, errorId, invalid, required]);

  return (
    <div className={cx(styles.field, className)}>
      <Label htmlFor={controlId} optional={optional}>
        {label}
      </Label>
      <FieldContext.Provider value={value}>{children}</FieldContext.Provider>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error}>
          <CircleExclamationPoint aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
