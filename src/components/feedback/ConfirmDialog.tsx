import { useEffect, useRef, useState, type ReactNode } from "react";
import { toApiError, userMessage, type ApiError } from "../../api/errors";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Textarea } from "../ui/Input";
import { Stack } from "../layout/Layout";
import { Alert } from "./Alert";
import { Dialog } from "./Dialog";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  /** danger: destructive (cancel invoice, disable, revoke). Focus starts on Cancel. */
  tone?: "default" | "danger";
  /** Ask for a reason (3 to 300 characters), which the backend records in the audit log. */
  reason?: { label: string; hint?: string };
  /** Runs the request. Throw (ApiError) to keep the dialog open with the error shown. */
  onConfirm: (reason: string) => Promise<void>;
  /** Turns an error into the sentence shown in the dialog. Defaults to userMessage. */
  describeError?: (e: ApiError) => string;
}

/**
 * Confirmation for consequential actions. While the request runs the dialog cannot be dismissed
 * and the confirm button ignores further clicks, so the action is sent once.
 */
export function ConfirmDialog({ open, onClose, title, description, children, confirmLabel, tone = "default", reason, onConfirm, describeError = userMessage }: ConfirmDialogProps) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string>();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      setText("");
      setError(null);
      setReasonError(undefined);
      setBusy(false);
    }
  }, [open]);

  async function confirm() {
    if (reason) {
      const t = text.trim();
      if (t.length < 3 || t.length > 300) {
        setReasonError("Enter a reason between 3 and 300 characters.");
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text.trim());
      onClose();
    } catch (e) {
      setError(describeError(toApiError(e)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      title={title}
      description={description}
      initialFocusRef={tone === "danger" && !reason ? cancelRef : undefined}
      actions={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} loading={busy} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Stack gap={4}>
      {children}
      {reason && (
        <Field label={reason.label} hint={reason.hint ?? "Recorded in the audit log. 3 to 300 characters."} error={reasonError}>
          <Textarea rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      )}
      {error && (
        <Alert tone="danger" live>
          {error}
        </Alert>
      )}
      </Stack>
    </Dialog>
  );
}
