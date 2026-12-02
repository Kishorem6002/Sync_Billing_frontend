import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./Button.module.css";
import { buttonClassName, trackPointer, type ButtonStyleOptions } from "./button-class";

export interface ButtonProps extends ComponentPropsWithRef<"button">, ButtonStyleOptions {
  /** 16px lucide icon before the label. */
  icon?: LucideIcon;
  /** 16px lucide icon after the label (for example an arrow). */
  trailingIcon?: LucideIcon;
  /** Shows a spinner, sets aria-busy and ignores clicks while keeping focus on the button. */
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant,
  size,
  block,
  icon: Icon,
  trailingIcon: TrailingIcon,
  loading = false,
  type = "button",
  className,
  children,
  onClick,
  onPointerEnter,
  onPointerLeave,
  "aria-disabled": ariaDisabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClassName({ variant, size, block }, className)}
      aria-busy={loading || undefined}
      aria-disabled={loading || ariaDisabled || undefined}
      onClick={(e) => {
        if (loading) {
          e.preventDefault();
          return;
        }
        onClick?.(e);
      }}
      onPointerEnter={(e) => {
        trackPointer(e);
        onPointerEnter?.(e);
      }}
      onPointerLeave={(e) => {
        trackPointer(e);
        onPointerLeave?.(e);
      }}
      {...rest}
    >
      {loading ? <LoaderCircle className={cx(styles.spinner, "motion-spin")} aria-hidden="true" /> : Icon && <Icon aria-hidden="true" strokeWidth={2} />}
      {children}
      {TrailingIcon && !loading && <TrailingIcon aria-hidden="true" strokeWidth={2} />}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentPropsWithRef<"button">, "children"> {
  icon: LucideIcon;
  /** Required accessible name: icon-only controls must say what they do. */
  label: string;
  /** "sm" (32px) is for dense components such as toasts and calendar headers only. */
  size?: "sm" | "md";
}

export function IconButton({ icon: Icon, label, size = "md", type = "button", className, ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} className={cx(styles.iconBtn, size === "sm" && styles.iconBtnSm, className)} {...rest}>
      <Icon aria-hidden="true" strokeWidth={2} />
    </button>
  );
}
