import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { cx } from "../../lib/cx";
import { IconButton } from "../ui/Button";
import styles from "./Dialog.module.css";

export interface DialogProps {
  open: boolean;
  /** Called on Escape, the close button or a backdrop click (when dismissible), and on native close. */
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Action buttons, right aligned. Put the primary action last. */
  actions?: ReactNode;
  size?: "default" | "wide" | "lg";
  /** "start": full-height sheet on the inline-start edge (mobile navigation). */
  placement?: "center" | "start";
  /**
   * false while a request is in flight or for flows that must be finished explicitly:
   * hides the close button and ignores Escape and backdrop clicks.
   */
  dismissible?: boolean;
  /** Element to focus on open. For destructive confirmations pass the Cancel button. */
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Modal dialog on the native <dialog> element: the page behind is inert, focus stays inside,
 * Escape closes, and focus returns to the element that opened it. Content mounts only while open.
 */
export function Dialog({ open, onClose, title, description, children, actions, size = "default", placement = "center", dismissible = true, initialFocusRef }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const openRef = useRef(open);
  const wasOpenRef = useRef(false);
  const closingProgrammaticallyRef = useRef(false);
  const backdropPointerDownRef = useRef(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    openRef.current = open;
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      if (!dlg.open) {
        const active = document.activeElement;
        returnTo.current = active instanceof HTMLElement && !active.closest("dialog") ? active : null;
        closingProgrammaticallyRef.current = false;
        dlg.showModal();
      }
      if (bodyRef.current) bodyRef.current.scrollTop = 0;
      dlg.scrollTop = 0;
      const target = initialFocusRef?.current ?? titleRef.current;
      target?.focus({ preventScroll: true });
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      if (dlg.open) {
        closingProgrammaticallyRef.current = true;
        dlg.close();
      }
      const el = returnTo.current;
      returnTo.current = null;
      if (el && el.isConnected && !el.closest("dialog")) el.focus({ preventScroll: true });
    }
  }, [open, initialFocusRef]);

  useEffect(() => {
    const dlg = ref.current;
    return () => {
      wasOpenRef.current = false;
      if (dlg?.open) {
        closingProgrammaticallyRef.current = true;
        dlg.close();
      }
      const el = returnTo.current;
      returnTo.current = null;
      if (el && el.isConnected && !el.closest("dialog")) el.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={cx(styles.dialog, size === "wide" && styles.wide, size === "lg" && styles.lg, placement === "start" && styles.sheet)}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClose={() => {
        if (closingProgrammaticallyRef.current) {
          closingProgrammaticallyRef.current = false;
          return;
        }
        if (!openRef.current) return;
        // Browsers may force-close on a repeated Escape even when cancel is prevented.
        if (dismissible) onClose();
        else ref.current?.showModal();
      }}
      onPointerDown={(e) => {
        backdropPointerDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropPointerDownRef.current;
        backdropPointerDownRef.current = false;
        if (dismissible && startedOnBackdrop && e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className={styles.inner}>
          <div className={styles.header}>
            <h2 ref={titleRef} id={titleId} tabIndex={-1} className={styles.title}>
              {title}
            </h2>
            {dismissible && <IconButton icon={X} label="Close" className={styles.close} onClick={onClose} />}
          </div>
          {description && (
            <p id={descId} className={styles.description}>
              {description}
            </p>
          )}
          {children && (
            <div ref={bodyRef} className={styles.body}>
              {children}
            </div>
          )}
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
    </dialog>
  );
}
