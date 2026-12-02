import { Download, ExternalLink, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { invoicesApi } from "../../api/endpoints";
import { toApiError, userMessage, type ApiError } from "../../api/errors";
import type { DocumentLink } from "../../api/types";
import { Alert } from "../../components/feedback/Alert";
import { Dialog } from "../../components/feedback/Dialog";
import { Skeleton } from "../../components/feedback/Skeleton";
import { Inline, Stack } from "../../components/layout/Layout";
import { Button } from "../../components/ui/Button";
import { buttonClassName } from "../../components/ui/button-class";
import styles from "../pages.module.css";

export interface PreviewTarget {
  kind: "invoice" | "credit-note";
  id: string;
  number: string;
}

/**
 * PDF preview (blueprint 5.12). The link is requested only when the dialog opens (every request
 * is audited), held in component state only, and never stored. "Open in new tab" is the fallback
 * if the storage origin refuses framing.
 */
export function DocumentPreview({ target, onClose }: { target: PreviewTarget | null; onClose: () => void }) {
  const [link, setLink] = useState<DocumentLink | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!target) return;
    let live = true;
    const req = target.kind === "invoice" ? invoicesApi.invoiceDocument(target.id) : invoicesApi.creditNoteDocument(target.id);
    req.then(
      (l) => live && setLink(l),
      (e: unknown) => live && setError(toApiError(e)),
    );
    return () => {
      live = false;
      setLink(null);
      setError(null);
    };
  }, [target, nonce]);

  const expired = link ? Date.parse(link.expires_at) <= Date.now() : false;

  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      size="wide"
      title={target ? <span className="mono">{target.number}</span> : ""}
      description="The link to this PDF is valid for a few minutes. Close and reopen to get a new one."
    >
      <Stack gap={4}>
        {error ? (
          <Alert
            tone={error.code === "DOCUMENT_NOT_READY" ? "info" : "danger"}
            action={
              <Button variant="secondary" size="sm" icon={RotateCw} onClick={() => setNonce((n) => n + 1)}>
                Try again
              </Button>
            }
          >
            {error.code === "DOCUMENT_NOT_READY" ? "The PDF is still being generated." : userMessage(error)}
          </Alert>
        ) : !link ? (
          <Skeleton height="60vh" />
        ) : (
          <>
            <Inline gap={2}>
              <a href={link.url} target="_blank" rel="noopener noreferrer" className={buttonClassName({ variant: "secondary", size: "sm" })}>
                <ExternalLink aria-hidden="true" size={16} /> Open in new tab
              </a>
              <a href={link.url} download className={buttonClassName({ variant: "secondary", size: "sm" })}>
                <Download aria-hidden="true" size={16} /> Download
              </a>
              {expired && (
                <Button size="sm" variant="ghost" icon={RotateCw} onClick={() => setNonce((n) => n + 1)}>
                  Get a new link
                </Button>
              )}
            </Inline>
            <iframe title={`PDF of ${target?.number}`} src={link.url} className={styles.pdfFrame} />
          </>
        )}
      </Stack>
    </Dialog>
  );
}
