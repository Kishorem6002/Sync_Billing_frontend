import { Ellipsis, ShieldPlus, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { usersApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import type { AdminUser } from "../../api/types";
import type { AdminRole } from "../../auth/roles";
import { useCan, useCurrentUser } from "../../auth/session-context";
import { DataTable } from "../../components/data/DataTable";
import { Alert } from "../../components/feedback/Alert";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { Dialog } from "../../components/feedback/Dialog";
import { ErrorState } from "../../components/feedback/ErrorState";
import { useToast } from "../../components/feedback/toast-context";
import { Stack } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Button, IconButton } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Choice";
import { Dropdown } from "../../components/ui/Dropdown";
import { Field } from "../../components/ui/Field";
import { TextInput } from "../../components/ui/Input";
import { RoleBadge, StatusBadge } from "../../components/ui/StatusBadge";
import { formatDate, formatDateTime, initials } from "../../lib/format";
import { useApi } from "../../lib/use-api";
import styles from "../pages.module.css";
import { AddAdministratorDialog } from "./AddAdministrator";

function AddUserDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (u: { name: string }) => void }) {
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [role, setRole] = useState<AdminRole | "">("");
  const [fe, setFe] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF({ name: "", email: "", password: "" });
    setRole("");
    setFe({});
    setError(null);
  }, [open]);

  async function submit() {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Enter the person's name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter an email address like name@example.com.";
    if (!role) e.role = "Choose a role.";
    if (f.password.length < 8 || f.password.length > 256) e.password = "8 to 256 characters.";
    setFe(e);
    if (Object.keys(e).length || !role) return;
    setBusy(true);
    setError(null);
    try {
      const u = await usersApi.create({ name: f.name.trim(), email: f.email.trim(), role, password: f.password });
      onCreated(u);
      onClose();
    } catch (err) {
      const x = toApiError(err);
      setFe(x.fieldErrors);
      setError(x.code === "CONFLICT" ? "A user with this email already exists." : userMessage(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      title="Add user"
      description="The person signs in with this email and the password you set."
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Add user
          </Button>
        </>
      }
    >
      <Stack gap={4}>
        <Field label="Name" error={fe.name}>
          <TextInput value={f.name} autoComplete="off" onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Email" error={fe.email}>
          <TextInput type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Role" hint={role === "ADMIN" ? "Full access, including users and settings." : role === "FINANCE" ? "Read invoices and revenue, download PDFs." : "No default: choose deliberately."} error={fe.role}>
          <Segmented<AdminRole | "">
            name="new-user-role"
            label="Role"
            value={role}
            onChange={setRole}
            options={[
              { value: "FINANCE", label: "Finance" },
              { value: "ADMIN", label: "Admin" },
            ]}
          />
        </Field>
        <Field label="Initial password" hint="8 to 256 characters. A long passphrase is best." error={fe.password}>
          <TextInput type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        {error && (
          <Alert tone="danger" live>
            {error}
          </Alert>
        )}
      </Stack>
    </Dialog>
  );
}

type Pending = { kind: "status"; user: AdminUser } | { kind: "role"; user: AdminUser };

/** Users and roles (blueprint 5.15): create, change role, enable or disable. */
export function UsersPage() {
  const can = useCan();
  const me = useCurrentUser();
  const { toast } = useToast();
  const q = useApi((signal) => usersApi.list({ signal }), []);
  const [addOpen, setAddOpen] = useState(false);
  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const manage = can("users:manage");

  return (
    <PageContainer>
      <PageHeader
        title="Users and roles"
        description="People who can sign in to Sync Billing."
        actions={
          manage && (
            <>
              <Button variant="secondary" icon={ShieldPlus} onClick={() => setAddAdminOpen(true)}>
                Add administrator
              </Button>
              <Button icon={UserPlus} onClick={() => setAddOpen(true)}>
                Add user
              </Button>
            </>
          )
        }
      />
      {created && (
        <Alert tone="info" title={`${created} was added`} action={<Button size="sm" variant="ghost" onClick={() => setCreated(null)}>Dismiss</Button>}>
          Share the password with them through a secure channel. Passwords can only be reset by an operator.
        </Alert>
      )}
      <DataTable
        caption="Users"
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (u) => (
              <span className={styles.person}>
                <span className={styles.avatar} aria-hidden="true">
                  {initials(u.name)}
                </span>
                <span className={styles.cellStack}>
                  <span className={styles.strong}>
                    {u.name}
                    {u.id === me.id && " (you)"}
                  </span>
                  <span className={styles.cellMeta}>{u.email}</span>
                </span>
              </span>
            ),
          },
          { id: "role", header: "Role", cell: (u) => <RoleBadge role={u.role} /> },
          { id: "status", header: "Status", cell: (u) => <StatusBadge domain="user" value={u.status} /> },
          { id: "last", header: "Last sign-in", nowrap: true, hideBelow: "lg", cell: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never") },
          { id: "created", header: "Created", nowrap: true, hideBelow: "lg", cell: (u) => formatDate(u.createdAt) },
          ...(manage
            ? [
                {
                  id: "act",
                  header: <span className="sr-only">Actions</span>,
                  cell: (u: AdminUser) =>
                    u.id === me.id ? (
                      <span className={styles.cellMeta}>You cannot change your own account</span>
                    ) : (
                      <Dropdown
                        align="end"
                        trigger={(p) => <IconButton {...p} size="sm" icon={Ellipsis} label={`Actions for ${u.name}`} />}
                        items={[
                          { id: "role", label: u.role === "ADMIN" ? "Change to Finance" : "Change to Admin", onSelect: () => setPending({ kind: "role", user: u }) },
                          { id: "status", label: u.status === "ACTIVE" ? "Disable" : "Enable", tone: u.status === "ACTIVE" ? "danger" : "default", onSelect: () => setPending({ kind: "status", user: u }) },
                        ]}
                      />
                    ),
                },
              ]
            : []),
        ]}
        rows={q.data?.items}
        rowKey={(u) => u.id}
        loading={q.loading}
        notice={q.error && <ErrorState error={q.error} onRetry={q.reload} />}
        empty="No users."
      />
      {manage && (
        <>
          <AddUserDialog
            open={addOpen}
            onClose={() => setAddOpen(false)}
            onCreated={(u) => {
              toast({ tone: "success", title: `${u.name} added` });
              setCreated(u.name);
              q.reload();
            }}
          />
          <AddAdministratorDialog
            open={addAdminOpen}
            onClose={() => setAddAdminOpen(false)}
            onCreated={(u) => {
              toast({ tone: "success", title: `${u.name} added as administrator` });
              setCreated(u.name);
              q.reload();
            }}
          />
          <ConfirmDialog
            open={pending?.kind === "role"}
            onClose={() => setPending(null)}
            title={pending ? `Change ${pending.user.name} to ${pending.user.role === "ADMIN" ? "Finance" : "Admin"}?` : ""}
            description="Their current sessions end and they must sign in again."
            confirmLabel="Change role"
            onConfirm={async () => {
              if (!pending) return;
              const role = pending.user.role === "ADMIN" ? "FINANCE" : "ADMIN";
              await usersApi.setRole(pending.user.id, role);
              toast({ tone: "success", title: `${pending.user.name} is now ${role === "ADMIN" ? "Admin" : "Finance"}` });
              q.reload();
            }}
          />
          <ConfirmDialog
            open={pending?.kind === "status"}
            onClose={() => setPending(null)}
            tone={pending?.user.status === "ACTIVE" ? "danger" : "default"}
            title={pending ? `${pending.user.status === "ACTIVE" ? "Disable" : "Enable"} ${pending.user.name}?` : ""}
            description={pending?.user.status === "ACTIVE" ? "They are signed out everywhere and cannot sign in until enabled." : "They can sign in again with their existing password."}
            confirmLabel={pending?.user.status === "ACTIVE" ? "Disable" : "Enable"}
            onConfirm={async () => {
              if (!pending) return;
              const status = pending.user.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
              await usersApi.setStatus(pending.user.id, status);
              toast({ tone: "success", title: `${pending.user.name} ${status === "ACTIVE" ? "enabled" : "disabled"}` });
              q.reload();
            }}
          />
        </>
      )}
    </PageContainer>
  );
}
