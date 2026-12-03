import { useEffect, useState } from "react";
import { usersApi } from "../../api/endpoints";
import { toApiError } from "../../api/errors";
import type { AdminAccountRequest, AdminUser } from "../../api/types";
import { Alert } from "../../components/feedback/Alert";
import { Dialog } from "../../components/feedback/Dialog";
import { Stack } from "../../components/layout/Layout";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/ui/Field";
import { TextInput } from "../../components/ui/Input";
import { adminCreateError, EMPTY_ADMIN_ACCOUNT, trimAdminAccount, validateAdminAccount, type AdminAccountErrors } from "./admin-account-form";

/**
 * One administrator form (name, email, password) shared by the login page (first-admin setup and
 * add-after-sign-in) and the Users page. There is no role field: the server always assigns ADMIN.
 */

export function AdminAccountFields({
  value,
  onChange,
  errors,
  idPrefix,
  inputClassName,
  disabled,
}: {
  value: AdminAccountRequest;
  onChange: (v: AdminAccountRequest) => void;
  errors: AdminAccountErrors;
  idPrefix: string;
  inputClassName?: string;
  disabled?: boolean;
}) {
  return (
    <>
      <Field label="Name" error={errors.name} id={`${idPrefix}-name`}>
        <TextInput name="name" autoComplete="name" value={value.name} disabled={disabled} className={inputClassName} onChange={(e) => onChange({ ...value, name: e.target.value })} />
      </Field>
      <Field label="Email" error={errors.email} id={`${idPrefix}-email`}>
        <TextInput
          type="email"
          name="email"
          autoComplete="off"
          inputMode="email"
          spellCheck={false}
          value={value.email}
          disabled={disabled}
          className={inputClassName}
          onChange={(e) => onChange({ ...value, email: e.target.value })}
        />
      </Field>
      <Field label="Password" hint="8 to 256 characters. A long passphrase is best." error={errors.password} id={`${idPrefix}-password`}>
        <TextInput
          type="password"
          name="new-password"
          autoComplete="new-password"
          value={value.password}
          disabled={disabled}
          className={inputClassName}
          onChange={(e) => onChange({ ...value, password: e.target.value })}
        />
      </Field>
    </>
  );
}

/** Users page: add an administrator through POST /auth/admins (same endpoint as the login page). */
export function AddAdministratorDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (u: Omit<AdminUser, "lastLoginAt">) => void }) {
  const [f, setF] = useState<AdminAccountRequest>(EMPTY_ADMIN_ACCOUNT);
  const [fe, setFe] = useState<AdminAccountErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF(EMPTY_ADMIN_ACCOUNT);
    setFe({});
    setError(null);
  }, [open]);

  async function submit() {
    const e = validateAdminAccount(f);
    setFe(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setError(null);
    try {
      const u = await usersApi.createAdmin(trimAdminAccount(f));
      onCreated(u);
      onClose();
    } catch (err) {
      const x = adminCreateError(toApiError(err));
      setFe(x.fields);
      setError(x.message);
      setF((v) => ({ ...v, password: "" }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      title="Add administrator"
      description="Administrators have full access, including users and settings."
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Add administrator
          </Button>
        </>
      }
    >
      <Stack gap={4}>
        <AdminAccountFields value={f} onChange={setF} errors={fe} idPrefix="dash-admin" disabled={busy} />
        {error && (
          <Alert tone="danger" live>
            {error}
          </Alert>
        )}
      </Stack>
    </Dialog>
  );
}
