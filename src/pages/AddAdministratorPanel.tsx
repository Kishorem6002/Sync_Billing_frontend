import { ShieldPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toApiError } from "../api/errors";
import type { AdminAccountRequest } from "../api/types";
import type { SessionUser } from "../auth/roles";
import { useSessionActions } from "../auth/session-context";
import { Alert } from "../components/feedback/Alert";
import { Stack } from "../components/layout/Layout";
import { Button } from "../components/ui/Button";
import styles from "./LoginPage.module.css";
import { AdminAccountFields } from "./users/AddAdministrator";
import { adminCreateError, EMPTY_ADMIN_ACCOUNT, trimAdminAccount, validateAdminAccount, type AdminAccountErrors } from "./users/admin-account-form";

interface PanelProps {
  firstSetup: boolean;
  onRegistered: (user: SessionUser) => void;
}

/** Open administrator sign-up panel on the login page (POST /api/admin/auth/register). */
export function AddAdministratorPanel({ firstSetup, onRegistered }: PanelProps) {
  const { register } = useSessionActions();
  const [f, setF] = useState<AdminAccountRequest>(EMPTY_ADMIN_ACCOUNT);
  const [fe, setFe] = useState<AdminAccountErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const v = validateAdminAccount(f);
    setFe(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    setError(null);
    try {
      const user = await register(trimAdminAccount(f));
      onRegistered(user);
    } catch (err) {
      const m = adminCreateError(toApiError(err));
      setFe(m.fields);
      setError(m.message);
      setF((s) => ({ ...s, password: "" }));
      setBusy(false);
    }
  }

  return (
    <Stack gap={6}>
      <Stack gap={2}>
        <h1 className="type-title">{firstSetup ? "Create the first administrator" : "Register administrator"}</h1>
        <p className="type-body">
          {firstSetup
            ? "No administrator exists yet. Create your administrator account to get started."
            : "Create a new administrator account and sign in directly to Sync Billing."}
        </p>
      </Stack>
      {error && (
        <Alert tone="danger" live>
          {error}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className={styles.form}>
        <AdminAccountFields value={f} onChange={setF} errors={fe} idPrefix="register-admin" inputClassName={styles.input} disabled={busy} />
        <Button type="submit" variant="primary" size="lg" block loading={busy} icon={ShieldPlus}>
          {busy ? "Creating account" : "Create administrator"}
        </Button>
      </form>
    </Stack>
  );
}
