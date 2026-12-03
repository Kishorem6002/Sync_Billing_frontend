import { Eye, EyeOff, LogIn, Moon, Receipt, Send, Sun } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toApiError, userMessage, type ApiError } from "../api/errors";
import type { LoginLocationState } from "../app/ProtectedRoute";
import { useRouteDocumentTitle } from "../app/route-handle";
import { HOME_PATH, type AdminRole } from "../auth/roles";
import { useSession, useSessionActions } from "../auth/session-context";
import { Alert } from "../components/feedback/Alert";
import { SkipLink, Stack } from "../components/layout/Layout";
import { Button, IconButton } from "../components/ui/Button";
import { Field } from "../components/ui/Field";
import { TextInput } from "../components/ui/Input";
import { Badge } from "../components/ui/Badge";
import { AppTile } from "../components/ui/Tile";
import { Segmented } from "../components/ui/Choice";
import { AddAdministratorPanel } from "./AddAdministratorPanel";
import { useSetupStatus } from "./setup-status";
import { cx } from "../lib/cx";
import { useTheme } from "../theme/theme-context";
import styles from "./LoginPage.module.css";

/** Sample lines for the showcase document. Illustrative only; never real data. */
const SAMPLE_LINES = [
  { item: "Annual software licence", qty: 1, amount: "₹48,000.00" },
  { item: "Implementation services", qty: 12, amount: "₹21,600.00" },
  { item: "Priority support", qty: 1, amount: "₹9,000.00" },
];

/** Light/dark switch using the app's theme preference (persisted under sb-theme). */
function ThemeSwitch() {
  const { resolved, setPreference } = useTheme();
  const next = resolved === "dark" ? "light" : "dark";
  return (
    <IconButton
      icon={resolved === "dark" ? Sun : Moon}
      label={`Switch to ${next} theme`}
      className={styles.themeSwitch}
      onClick={() => setPreference(next)}
    />
  );
}

/**
 * Decorative product showcase: an issued invoice with the states Sync Billing actually tracks
 * (issued, PDF ready, paid, callback delivered). Hidden from assistive tech; sample values only.
 */
function InvoiceShowcase() {
  return (
    <div className={styles.visual} aria-hidden="true">
      <div className={styles.showcase}>
        <p className={styles.headline}>Every invoice issued, numbered and delivered.</p>

        <div className={styles.stage}>
          <div className={styles.invoice}>
            <div className={styles.invHead}>
              <div className={styles.invBrand}>
                <AppTile app="billing" icon={Receipt} size="sm" />
                <span>Sample Supplier Pvt Ltd</span>
              </div>
              <div className={styles.invMeta}>
                <span className={styles.invTitle}>Tax invoice</span>
                <span className="mono">INV-2026-00142</span>
              </div>
            </div>

            <div className={styles.invParties}>
              <div>
                <span className={styles.invLabel}>Billed to</span>
                <span className={styles.invStrong}>Sample Customer Ltd</span>
                <span>Bengaluru, KA</span>
              </div>
              <div>
                <span className={styles.invLabel}>Issued</span>
                <span className={styles.invStrong}>02 Dec 2026</span>
                <span>Due 01 Jan 2027</span>
              </div>
            </div>

            <div className={styles.invTable}>
              <div className={cx(styles.invRow, styles.invRowHead)}>
                <span>Item</span>
                <span>Qty</span>
                <span>Amount</span>
              </div>
              {SAMPLE_LINES.map((l) => (
                <div key={l.item} className={styles.invRow}>
                  <span>{l.item}</span>
                  <span>{l.qty}</span>
                  <span>{l.amount}</span>
                </div>
              ))}
            </div>

            <div className={styles.invTotals}>
              <div>
                <span>Subtotal</span>
                <span>₹78,600.00</span>
              </div>
              <div>
                <span>Tax 18%</span>
                <span>₹14,148.00</span>
              </div>
              <div className={styles.invGrand}>
                <span>Total</span>
                <span>₹92,748.00</span>
              </div>
            </div>
          </div>

          <div className={cx(styles.card, styles.cardStatus)}>
            <span className={styles.cardLabel}>Status</span>
            <div className={styles.cardBadges}>
              <Badge tone="success">Issued</Badge>
              <Badge>PDF ready</Badge>
            </div>
          </div>

          <div className={cx(styles.card, styles.cardPayment)}>
            <span className={styles.cardLabel}>Payment</span>
            <span className={styles.cardAmount}>₹92,748.00</span>
            <Badge tone="success">Paid</Badge>
          </div>

          <div className={cx(styles.card, styles.cardCallback)}>
            <span className={styles.cardIcon}>
              <Send aria-hidden="true" />
            </span>
            <div className={styles.cardText}>
              <span className={styles.cardStrong}>Callback delivered</span>
              <span className={styles.cardLabel}>Sent to your connected app</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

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
  useRouteDocumentTitle();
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
  // "Register admin" is always available; auto-selected on initial load when zero accounts exist.
  const [selectedMode, setSelectedMode] = useState<"signin" | "add-admin" | null>(null);
  const setup = useSetupStatus();
  const mode = selectedMode ?? (setup.probe.state === "open" ? "add-admin" : "signin");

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
    <div className={styles.page}>
      <SkipLink />
      <main id="main" className={styles.auth}>
        <div className={cx(styles.authInner, "motion-panel-in")}>
          <div className={styles.brand}>
            <AppTile app="billing" icon={Receipt} />
            <span className={styles.brandName}>Sync Billing</span>
          </div>
          <Stack gap={6}>
            <Segmented<"signin" | "add-admin">
              name="auth-mode"
              label="Sign in or register administrator"
              value={mode}
              onChange={(m) => {
                setSelectedMode(m);
                setError(null);
              }}
              options={[
                { value: "signin", label: "Sign in" },
                { value: "add-admin", label: "Register admin" },
              ]}
            />
            {mode === "add-admin" ? (
              <AddAdministratorPanel
                firstSetup={setup.probe.state === "open"}
                onRegistered={(user) => navigate(safeReturn(state.from, user.role), { replace: true })}
              />
            ) : (
            <>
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
            </>
            )}
          </Stack>
        </div>
        <p className={styles.footer}>
          Powered by{" "}
          <a className="link" href="https://efiqone.com" target="_blank" rel="noopener noreferrer">
            EFIQONE
          </a>
        </p>
        <ThemeSwitch />
      </main>
      <InvoiceShowcase />
    </div>
  );
}
