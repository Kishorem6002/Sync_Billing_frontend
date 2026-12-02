import { Eye, EyeOff, LogIn } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toApiError, userMessage, type ApiError } from "../api/errors";
import type { LoginLocationState } from "../app/ProtectedRoute";
import { HOME_PATH, type AdminRole } from "../auth/roles";
import { useSession, useSessionActions } from "../auth/session-context";
import { Alert } from "../components/feedback/Alert";
import { Stack } from "../components/layout/Layout";
import { Button, IconButton } from "../components/ui/Button";
import { Field } from "../components/ui/Field";
import { TextInput } from "../components/ui/Input";
import styles from "./LoginPage.module.css";

/** Only return to a path inside the signed-in role's own area; never to another origin. */
function safeReturn(from: string | undefined, role: AdminRole): string {
  const home = HOME_PATH[role];
  const prefix = role === "ADMIN" ? "/admin/" : "/finance/";
  return from && from.startsWith(prefix) && !from.startsWith("//") ? from : home;
}

/** Blueprint 5.1 messages. Never say whether the email exists. */
function loginMessage(e: ApiError): string {
  switch (e.code) {
    case "UNAUTHENTICATED":
    case "VALIDATION_FAILED":
      return "Email or password is incorrect.";
    case "ACCOUNT_LOCKED":
      return "This account is locked for 15 minutes after repeated failed sign-ins.";
    case "RATE_LIMITED":
      return "Too many attempts. Wait a few minutes and try again.";
    case "FORBIDDEN":
    case "CSRF_INVALID":
      return "Sign-in was blocked because this page's address is not allowed by the server. Contact your administrator.";
    default:
      return userMessage(e);
  }
}

/** One shared sign-in for Admin and Finance (approved decision 1). POST /api/admin/auth/login. */
export function LoginPage() {
  const session = useSession();
  const { signIn } = useSessionActions();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LoginLocationState;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const alertRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (error) alertRef.current?.focus();
  }, [error]);

  if (session.status === "signed-in" && !busy) return <Navigate to={safeReturn(state.from, session.user.role)} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const fe: typeof fieldErrors = {};
    if (!email.trim()) fe.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+$/.test(email.trim())) fe.email = "Enter an email address like name@example.com.";
    if (!password) fe.password = "Enter your password.";
    setFieldErrors(fe);
    if (fe.email || fe.password) {
      if (fe.email) emailRef.current?.focus();
      else document.getElementById("login-password")?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = await signIn(email.trim(), password);
      navigate(safeReturn(state.from, user.role), { replace: true });
    } catch (err) {
      setPassword("");
      setError(loginMessage(toApiError(err)));
      setBusy(false);
    }
  }

  return (
    <Stack gap={6}>
      <Stack gap={2}>
        <h1 className="type-title">Sign in</h1>
        <p className="type-body">Use the email and password your Sync Billing administrator gave you.</p>
      </Stack>

      {state.expired && !error && (
        <Alert tone="info" live>
          Your session ended. Sign in again to continue.
        </Alert>
      )}
      {error && (
        <Alert ref={alertRef} tone="danger" live>
          {error}
        </Alert>
      )}

      <form noValidate onSubmit={onSubmit} className={styles.form}>
        <Field label="Email" error={fieldErrors.email} id="login-email">
          <TextInput
            ref={emailRef}
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            spellCheck={false}
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={styles.input}
          />
        </Field>
        <Field label="Password" error={fieldErrors.password} id="login-password">
          <span className={styles.passwordWrap}>
            <TextInput
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={styles.input}
            />
            <IconButton
              icon={showPassword ? EyeOff : Eye}
              label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              size="sm"
              className={styles.reveal}
              onClick={() => setShowPassword((v) => !v)}
            />
          </span>
        </Field>
        <Button type="submit" variant="primary" size="lg" block loading={busy} icon={LogIn}>
          {busy ? "Signing in" : "Sign in"}
        </Button>
      </form>

      <p className="type-meta">Forgot your password? Ask your Sync Billing administrator.</p>
    </Stack>
  );
}
