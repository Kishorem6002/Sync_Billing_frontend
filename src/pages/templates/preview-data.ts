import { useEffect, useState } from "react";
import { catalogApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import type { DesignOptions, InvoiceTemplateKey, InvoiceTemplatePreview, PreviewScenario } from "../../api/types";

export type Zoom = "fit-width" | "fit-page" | number;

export const SCENARIOS: Array<{ value: PreviewScenario; label: string }> = [
  { value: "intra", label: "Same state" },
  { value: "inter", label: "Other state" },
  { value: "long", label: "Multi-page" },
];

export interface PreviewRequest {
  supplierId: string | null;
  key: InvoiceTemplateKey;
  options: Partial<DesignOptions>;
  scenario: PreviewScenario;
}

/**
 * Fetches the server-rendered preview HTML (the same HTML the PDF renderer prints). Requests are
 * debounced and superseded requests are aborted, so typing in a control stays responsive.
 */
export function useTemplatePreview(req: PreviewRequest | null, delayMs = 220, refreshKey = 0) {
  const [data, setData] = useState<InvoiceTemplatePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const reqKey = req ? JSON.stringify(req) : null;

  useEffect(() => {
    if (!reqKey) return;
    const body = JSON.parse(reqKey) as PreviewRequest;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setPendingKey(reqKey);
      catalogApi
        .previewInvoiceTemplate(body, { signal: ctrl.signal })
        .then((r) => {
          setData(r);
          setError(null);
        })
        .catch((e) => {
          if (!ctrl.signal.aborted) setError(userMessage(toApiError(e)));
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setPendingKey(null);
        });
    }, delayMs);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [reqKey, delayMs, refreshKey]);

  return { data, error, updating: pendingKey !== null };
}

