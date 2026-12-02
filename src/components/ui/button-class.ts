import type { PointerEvent } from "react";
import { cx } from "../../lib/cx";
import styles from "./Button.module.css";

/** Official variants (README 8.1) plus the extended danger variant (README 12.2). */
export type ButtonVariant = "primary" | "secondary" | "brand" | "ghost" | "inverse" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
}

/**
 * Class names for the official button look. Use it to style a router link as a button so
 * links and buttons never get two separate implementations.
 */
export function buttonClassName({ variant = "primary", size = "md", block = false }: ButtonStyleOptions = {}, extra?: string): string {
  return cx(styles.btn, styles[variant], size !== "md" && styles[size], block && styles.block, extra);
}

/** Tracks where the pointer entered and left, so the hover fill grows from that point. */
export function trackPointer(e: PointerEvent<HTMLElement>): void {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
}
