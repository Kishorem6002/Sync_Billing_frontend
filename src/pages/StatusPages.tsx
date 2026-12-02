import { CircleExclamationPoint, Compass, Lock, RotateCw } from "lucide-react";
import { Link, useRouteError } from "react-router-dom";
import { HOME_PATH } from "../auth/roles";
import { useSession } from "../auth/session-context";
import { EmptyState } from "../components/feedback/EmptyState";
import { PageContainer } from "../components/layout/Page";
import { PublicLayout } from "../components/shell/PublicLayout";
import { Button } from "../components/ui/Button";
import { buttonClassName } from "../components/ui/button-class";
import { Card } from "../components/ui/Card";

export interface NotFoundPageProps {
  /** Where the recovery link goes: the area dashboard inside the shell, sign in outside it. */
  homeTo: string;
  homeLabel: string;
  /** true inside the application shell (adds the page column and card). */
  inShell?: boolean;
}

export function NotFoundPage({ homeTo, homeLabel, inShell = false }: NotFoundPageProps) {
  const content = (
    <EmptyState
      art={Compass}
      tone="neutral"
      framed={false}
      headingLevel={1}
      title="Page not found"
      description="The address may be mistyped, or the page may have moved."
      actions={
        <Link to={homeTo} className={buttonClassName({ variant: "secondary" })}>
          {homeLabel}
        </Link>
      }
    />
  );
  return inShell ? (
    <PageContainer>
      <Card>{content}</Card>
    </PageContainer>
  ) : (
    content
  );
}

/** Blueprint section 4.6: shown when the signed-in role may not open the requested area. */
export function UnauthorizedPage() {
  const session = useSession();
  const home = session.status === "signed-in" ? HOME_PATH[session.user.role] : "/login";
  return (
    <EmptyState
      art={Lock}
      tone="neutral"
      framed={false}
      headingLevel={1}
      title="You do not have access to this page"
      description="Ask an administrator if you need access."
      actions={
        <Link to={home} className={buttonClassName({ variant: "secondary" })}>
          {session.status === "signed-in" ? "Back to dashboard" : "Go to sign in"}
        </Link>
      }
    />
  );
}

/** Router error boundary: a rendering or loading failure shows this instead of a blank page. */
export function RouteErrorPage() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <PublicLayout>
      <EmptyState
        art={CircleExclamationPoint}
        tone="neutral"
        framed={false}
        headingLevel={1}
        title="Something went wrong"
        description="This page could not be shown. Reloading usually fixes it."
        actions={
          <Button variant="secondary" icon={RotateCw} onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      />
    </PublicLayout>
  );
}
