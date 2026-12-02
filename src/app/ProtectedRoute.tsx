import { CloudOff, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { userMessage } from "../api/errors";
import { EmptyState } from "../components/feedback/EmptyState";
import { PublicLayout } from "../components/shell/PublicLayout";
import { Button } from "../components/ui/Button";
import { HOME_PATH, type AdminRole } from "../auth/roles";
import { useSession, useSessionActions } from "../auth/session-context";

export interface ProtectedRouteProps {
  /** The role this area belongs to. The backend role decides; the URL never does. */
  role: AdminRole;
  children: ReactNode;
}

/** State passed to /login so it can return the user to where they were. */
export interface LoginLocationState {
  from?: string;
  expired?: boolean;
}

/**
 * Route boundary for an authenticated area. Visibility only: the backend authorizes every API
 * call with the role stored in its database, whatever the interface shows.
 */
export function ProtectedRoute({ role, children }: ProtectedRouteProps) {
  const session = useSession();
  const { retry } = useSessionActions();
  const location = useLocation();

  switch (session.status) {
    case "checking":
      return (
        <p role="status" className="sr-only">
          Checking your session
        </p>
      );
    case "unavailable":
      return (
        <PublicLayout>
          <EmptyState
            art={CloudOff}
            tone="neutral"
            framed={false}
            headingLevel={1}
            title="Sync Billing is not reachable"
            description={userMessage(session.error)}
            actions={
              <Button variant="secondary" icon={RotateCw} onClick={retry}>
                Try again
              </Button>
            }
          />
        </PublicLayout>
      );
    case "signed-out":
      return (
        <Navigate
          to="/login"
          replace
          state={{ from: location.pathname + location.search, expired: session.reason === "expired" } satisfies LoginLocationState}
        />
      );
    case "signed-in":
      // A Finance user on an /admin URL (or the reverse) goes to their own area's equivalent home.
      return session.user.role === role ? children : <Navigate to="/unauthorized" replace state={{ home: HOME_PATH[session.user.role] }} />;
  }
}
