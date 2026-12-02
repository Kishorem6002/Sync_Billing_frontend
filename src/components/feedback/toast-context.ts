import { createContext, useContext, type ReactNode } from "react";

export type ToastTone = "success" | "info" | "warning" | "danger";

export interface ToastOptions {
  tone?: ToastTone;
  title: ReactNode;
  description?: ReactNode;
  /**
   * Milliseconds before it leaves. Defaults: success 5s, info and warning 7s, danger stays until
   * dismissed (errors must not disappear before they are read). Timers pause on hover and focus.
   */
  duration?: number;
}

export interface ToastApi {
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
