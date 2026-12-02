import { ChevronDown } from "lucide-react";
import type { ComponentPropsWithRef } from "react";
import { cx } from "../../lib/cx";
import { useFieldControl } from "./field-context";
import styles from "./Field.module.css";

export interface SelectProps extends ComponentPropsWithRef<"select"> {
  compact?: boolean;
  invalid?: boolean;
}

/**
 * Official select: the native <select> (best keyboard and screen-reader support) styled like
 * the input, with a chevron. Pass <option> elements as children.
 */
export function Select({ compact, className, children, ...props }: SelectProps) {
  const controlProps = useFieldControl(props);
  return (
    <span className={cx(styles.select, className)}>
      <select className={cx(styles.input, compact && styles.compact)} {...controlProps}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" strokeWidth={2} />
    </span>
  );
}
