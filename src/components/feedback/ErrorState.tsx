import { RotateCw } from "lucide-react";
import { userMessage, type ApiError } from "../../api/errors";
import { Button } from "../ui/Button";
import { Alert } from "./Alert";

/**
 * Blueprint section 4.4: inline error in the affected card with "Try again". 5xx errors show the
 * request id so support can trace them. 503 dependency outages use the warning tone.
 */
export function ErrorState({ error, onRetry, title }: { error: ApiError; onRetry?: () => void; title?: string }) {
  const tone = error.code === "DEPENDENCY_UNAVAILABLE" || error.code === "SERVER_BUSY" || error.code === "RATE_LIMITED" ? "warning" : "danger";
  return (
    <Alert
      tone={tone}
      title={title}
      action={
        onRetry && (
          <Button variant="secondary" size="sm" icon={RotateCw} onClick={onRetry}>
            Try again
          </Button>
        )
      }
    >
      {userMessage(error)}
      {error.requestId && (
        <>
          {" "}
          Reference <span className="mono">{error.requestId}</span>
        </>
      )}
    </Alert>
  );
}
