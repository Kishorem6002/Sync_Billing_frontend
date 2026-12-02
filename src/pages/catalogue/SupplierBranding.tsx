import { Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { catalogApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import type { BrandingAsset, BrandingAssetKind, Supplier } from "../../api/types";
import { Alert } from "../../components/feedback/Alert";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { Dialog } from "../../components/feedback/Dialog";
import { useToast } from "../../components/feedback/toast-context";
import { Stack } from "../../components/layout/Layout";
import { Button } from "../../components/ui/Button";
import css from "./SupplierBranding.module.css";

const KINDS: Array<{ kind: BrandingAssetKind; label: string; hint: string }> = [
  { kind: "logo", label: "Logo", hint: "Top left of the invoice. A wide image with a transparent background works best." },
  { kind: "stamp", label: "Company stamp", hint: "Round seal beside the signature. Square, transparent PNG." },
  { kind: "signature", label: "Signature", hint: "Above the authorized signatory's name. Transparent PNG." },
];

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
const ACCEPT = ALLOWED_TYPES.join(",");
const MAX_BYTES = 1024 * 1024;

/**
 * Inspects file header magic bytes only when the browser reports an empty file.type, so valid
 * PNG/JPEG/WebP files without an OS MIME association reach backend magic-byte validation.
 */
async function detectImageMime(file: File): Promise<string> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return "image/png";
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return "image/webp";
  }
  return "application/octet-stream";
}

/** Single upload/replace/remove card for one asset kind (logo, stamp, or signature). */
export function SingleBrandingAsset({
  supplier,
  kind,
  compact = false,
  disabled = false,
  onChanged,
  onUploaded,
}: {
  supplier: Supplier;
  kind: BrandingAssetKind;
  compact?: boolean;
  disabled?: boolean;
  onChanged: () => void | Promise<unknown>;
  onUploaded?: () => void;
}) {
  const meta = KINDS.find((k) => k.kind === kind)!;
  return (
    <AssetSlot
      supplier={supplier}
      {...meta}
      asset={supplier[kind] ?? null}
      compact={compact}
      disabled={disabled}
      onChanged={onChanged}
      onUploaded={onUploaded}
    />
  );
}

/** Inline 3-slot grid for uploading, previewing, replacing and removing branding assets. */
export function BrandingAssetsGrid({
  supplier,
  disabled = false,
  onChanged,
}: {
  supplier: Supplier;
  disabled?: boolean;
  onChanged: () => void | Promise<unknown>;
}) {
  return (
    <div className={css.grid}>
      {KINDS.map((k) => (
        <AssetSlot key={k.kind} supplier={supplier} {...k} asset={supplier[k.kind] ?? null} disabled={disabled} onChanged={onChanged} />
      ))}
    </div>
  );
}

/**
 * Logo, stamp and signature for a supplier. Each image is uploaded, replaced or removed on its
 * own and takes effect for invoices issued afterwards; issued invoices keep the images they
 * were issued with.
 */
export function SupplierBrandingDialog({ open, supplier, onClose, onChanged }: { open: boolean; supplier: Supplier | null; onClose: () => void; onChanged: () => void | Promise<unknown> }) {
  return (
    <Dialog
      open={open && !!supplier}
      onClose={onClose}
      size="wide"
      title={supplier ? `Invoice images for ${supplier.legalName}` : "Invoice images"}
      description="PNG, JPEG or WebP, up to 1 MB each. Changes apply to invoices issued from now on; issued invoices keep their original images."
      actions={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {supplier && <BrandingAssetsGrid supplier={supplier} onChanged={onChanged} />}
    </Dialog>
  );
}

function AssetSlot({
  supplier,
  kind,
  label,
  hint,
  asset,
  compact = false,
  disabled,
  onChanged,
  onUploaded,
}: {
  supplier: Supplier;
  kind: BrandingAssetKind;
  label: string;
  hint: string;
  asset: BrandingAsset | null;
  compact?: boolean;
  disabled: boolean;
  onChanged: () => void | Promise<unknown>;
  onUploaded?: () => void;
}) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  // Keyed by the image hash, so a stale preview is never shown for a replaced image.
  const [preview, setPreview] = useState<{ sha: string; url: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  // Load the current image through the authenticated API (the sha256 changes on every replace).
  const sha = asset?.sha256;
  useEffect(() => {
    if (!sha) return;
    const ctrl = new AbortController();
    let url: string | null = null;
    catalogApi
      .supplierAsset(supplier.id, kind, { signal: ctrl.signal })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setPreview({ sha, url });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setPreview({ sha, url: null });
      });
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [supplier.id, kind, sha]);

  const current = preview && preview.sha === sha ? preview : null;

  async function upload(file: File) {
    setError(null);
    const declaredType = file.type.split(";")[0]!.trim().toLowerCase();
    if (declaredType && !(ALLOWED_TYPES as readonly string[]).includes(declaredType)) {
      if (fileRef.current) fileRef.current.value = "";
      return setError("Choose a PNG, JPEG or WebP image.");
    }
    if (file.size === 0) {
      if (fileRef.current) fileRef.current.value = "";
      return setError("The file is empty.");
    }
    if (file.size > MAX_BYTES) {
      if (fileRef.current) fileRef.current.value = "";
      return setError("The image must be 1 MB or smaller.");
    }
    setBusy(true);
    try {
      const contentType = declaredType || (await detectImageMime(file));
      await catalogApi.uploadSupplierAsset(supplier.id, kind, file, contentType);
      toast({ tone: "success", title: `${label} ${asset ? "replaced" : "uploaded"}` });
      onUploaded?.();
      await onChanged();
    } catch (e) {
      const x = toApiError(e);
      setError(x.code === "VALIDATION_FAILED" || x.code === "MALFORMED_REQUEST" ? x.message : userMessage(x));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <section className={compact ? `${css.slot} ${css.compact}` : css.slot} aria-label={label}>
      <h3 className="type-label">{label}</h3>
      <div className={css.preview}>
        {asset && current?.url ? (
          <img src={current.url} alt={`Current ${label.toLowerCase()}`} />
        ) : (
          <span className={css.empty}>{!asset ? "Not set" : current ? "Preview unavailable" : "Loading..."}</span>
        )}
      </div>
      {asset && (
        <p className={css.meta}>
          {asset.width} x {asset.height} px, {Math.max(1, Math.round(asset.byteSize / 1024))} KB
        </p>
      )}
      {!compact && <p className={css.hint}>{hint}</p>}
      <Stack gap={2}>
        <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        {!disabled && (
          <div className={compact ? css.compactActions : undefined}>
            <Button size="sm" variant="secondary" icon={Upload} loading={busy} onClick={() => fileRef.current?.click()}>
              {asset ? "Replace" : "Upload"}
            </Button>
            {asset && (
              <Button size="sm" variant="ghost" icon={Trash2} disabled={busy} onClick={() => setConfirmRemove(true)}>
                Remove
              </Button>
            )}
          </div>
        )}
        {error && (
          <Alert tone="danger" live>
            {error}
          </Alert>
        )}
      </Stack>
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        tone="danger"
        title={`Remove the ${label.toLowerCase()}?`}
        description="New invoices will be issued without it. Invoices already issued keep it."
        confirmLabel="Remove"
        onConfirm={async () => {
          await catalogApi.removeSupplierAsset(supplier.id, kind);
          toast({ tone: "success", title: `${label} removed` });
          await onChanged();
        }}
      />
    </section>
  );
}
