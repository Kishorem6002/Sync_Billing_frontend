import { CircleCheck, CircleExclamationPoint, Info, TriangleExclamationPoint, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { prefersReducedMotion } from "../../lib/motion";
import { IconButton } from "../ui/Button";
import { ToastContext, type ToastOptions, type ToastTone } from "./toast-context";
import styles from "./Toast.module.css";

interface ToastRecord extends Required<Pick<ToastOptions, "title">> {
  id: string;
  tone: ToastTone;
  description?: ReactNode;
  duration: number;
  leaving: boolean;
}

const MAX_VISIBLE = 4;
const LEAVE_MS = 300;
const DEFAULT_DURATION: Record<ToastTone, number> = { success: 5000, info: 7000, warning: 7000, danger: Infinity };
const ICONS: Record<ToastTone, LucideIcon> = { success: CircleCheck, info: Info, warning: TriangleExclamationPoint, danger: CircleExclamationPoint };

let counter = 0;

/**
 * Hosts the toast region and exposes useToast(). Polite announcements for success, info and
 * warning; errors use role="alert". Timers pause while the pointer or focus is in the region.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [paused, setPaused] = useState(false);
  const removeTimers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    if (removeTimers.current.has(id)) return;
    setToasts((all) => all.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    const remove = () => {
      removeTimers.current.delete(id);
      setToasts((all) => all.filter((t) => t.id !== id));
    };
    if (prefersReducedMotion()) remove();
    else removeTimers.current.set(id, window.setTimeout(remove, LEAVE_MS));
  }, []);

  const toast = useCallback((o: ToastOptions) => {
    counter += 1;
    const tone = o.tone ?? "success";
    const record: ToastRecord = {
      id: `toast-${counter}`,
      tone,
      title: o.title,
      description: o.description,
      duration: o.duration ?? DEFAULT_DURATION[tone],
      leaving: false,
    };
    setToasts((all) => [...all, record].slice(-MAX_VISIBLE));
    return record.id;
  }, []);

  useEffect(() => {
    const timers = removeTimers.current;
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  const api = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section
        aria-label="Notifications"
        className={styles.region}
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
        }}
      >
        <ol className={styles.list} aria-live="polite" aria-relevant="additions">
          {toasts.map((t) => (
            <ToastItem key={t.id} toast={t} paused={paused} onDismiss={dismiss} />
          ))}
        </ol>
      </section>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, paused, onDismiss }: { toast: ToastRecord; paused: boolean; onDismiss: (id: string) => void }) {
  const remaining = useRef(toast.duration);
  const Icon = ICONS[toast.tone];

  useEffect(() => {
    if (paused || toast.leaving || !Number.isFinite(remaining.current)) return;
    const started = Date.now();
    const timer = window.setTimeout(() => onDismiss(toast.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [paused, toast.id, toast.leaving, onDismiss]);

  return (
    <li
      role={toast.tone === "danger" ? "alert" : undefined}
      className={cx(styles.toast, styles[toast.tone], toast.leaving ? "motion-toast-out" : "motion-panel-in")}
    >
      <Icon className={styles.icon} aria-hidden="true" strokeWidth={2} />
      <div className={styles.text}>
        <p className={styles.title}>{toast.title}</p>
        {toast.description && <p className={styles.description}>{toast.description}</p>}
      </div>
      <IconButton icon={X} label="Dismiss notification" size="sm" className={styles.close} onClick={() => onDismiss(toast.id)} />
    </li>
  );
}
