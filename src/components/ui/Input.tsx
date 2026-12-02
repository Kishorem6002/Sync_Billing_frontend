import type { LucideIcon } from "lucide-react";
import type { ComponentPropsWithRef } from "react";
import { cx } from "../../lib/cx";
import { useFieldControl } from "./field-context";
import styles from "./Field.module.css";

export interface TextInputProps extends ComponentPropsWithRef<"input"> {
  /** 16px lucide icon inside the left edge (for example Search). */
  icon?: LucideIcon;
  /** 36px toolbar size. Use only inside table toolbars. */
  compact?: boolean;
  /** Marks the control invalid when it is not inside a <Field error>. */
  invalid?: boolean;
}

/** Official text input. Inside <Field> it gets its id, aria-invalid and aria-describedby. */
export function TextInput({ icon: Icon, compact, className, ...props }: TextInputProps) {
  const controlProps = useFieldControl(props);
  const input = <input className={cx(styles.input, compact && styles.compact, !Icon && className)} {...controlProps} />;
  if (!Icon) return input;
  return (
    <span className={cx(styles.withIcon, compact && styles.compactWrap, className)}>
      <Icon aria-hidden="true" strokeWidth={2} />
      {input}
    </span>
  );
}

export interface TextareaProps extends ComponentPropsWithRef<"textarea"> {
  invalid?: boolean;
}

/** Official textarea: same as the input, auto height, vertical resize. */
export function Textarea({ className, rows = 4, ...props }: TextareaProps) {
  const controlProps = useFieldControl(props);
  return <textarea rows={rows} className={cx(styles.input, className)} {...controlProps} />;
}
