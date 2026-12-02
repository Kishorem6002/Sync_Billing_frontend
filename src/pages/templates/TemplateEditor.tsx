import { ArrowDown, ArrowLeft, ArrowUp, Copy, GripVertical, RotateCcw, Star } from "lucide-react";
import { useState, type ReactNode } from "react";
import { catalogApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import type {
  DesignOptions,
  DesignSections,
  FontKey,
  PreviewScenario,
  SectionOrderKey,
  Supplier,
  TemplateKey,
} from "../../api/types";
import { Alert } from "../../components/feedback/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button, IconButton } from "../../components/ui/Button";
import { Checkbox } from "../../components/ui/Checkbox";
import { Segmented } from "../../components/ui/Choice";
import { Field } from "../../components/ui/Field";
import { Textarea, TextInput } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { useToast } from "../../components/feedback/toast-context";
import { SingleBrandingAsset } from "../catalogue/SupplierBranding";
import {
  blankSupplier,
  buildSupplierBody,
  formatSupplierErrorsSummary,
  SUPPLIER_MAX_LEN,
  supplierFormFromSupplier,
  validateSupplierForm,
  type SupplierForm,
} from "../catalogue/supplier-form";
import { InvoicePreview, ZoomControls } from "./InvoicePreview";
import { SCENARIOS, useTemplatePreview, type Zoom } from "./preview-data";
import css from "./templates.module.css";

export type EditorTarget =
  | { kind: "builtin"; key: TemplateKey; name: string; defaults: DesignOptions; options: DesignOptions; customized: boolean; protected: boolean }
  | { kind: "custom"; id: string; baseKey: TemplateKey; name: string; defaults: DesignOptions; options: DesignOptions }
  | { kind: "new"; baseKey: TemplateKey; initialName: string; defaults: DesignOptions; initialOptions: DesignOptions; fromProtected?: boolean };

const FONTS: Array<{ value: FontKey; label: string }> = [
  { value: "helvetica", label: "Helvetica / Arial (clean sans)" },
  { value: "verdana", label: "Verdana (wide sans)" },
  { value: "trebuchet", label: "Trebuchet (friendly sans)" },
  { value: "georgia", label: "Georgia (modern serif)" },
  { value: "palatino", label: "Palatino (book serif)" },
  { value: "times", label: "Times (traditional serif)" },
];

const SWATCHES = ["#1f2937", "#1e3a8a", "#0f766e", "#15803d", "#7c2d12", "#9f1239", "#4338ca", "#b45309"];

const DEFAULT_ORDER: SectionOrderKey[] = ["details", "parties", "items", "summary"];

const ORDER_LABELS: Record<SectionOrderKey, string> = {
  details: "Invoice info (No., Dates, Supply)",
  parties: "Bill To & Ship To addresses",
  items: "Line items & GST table",
  summary: "Totals, words, notes, bank & sign",
};

const SECTION_LABELS: Array<[keyof DesignSections, string, string?]> = [
  ["logo", "Company logo"],
  ["shipTo", "Ship To address"],
  ["hsn", "HSN/SAC codes", "Required on tax invoices above the turnover threshold."],
  ["amountInWords", "Total in words"],
  ["notes", "Notes and payment instructions"],
  ["bankDetails", "Bank details"],
  ["paymentDetails", "Payment received details"],
  ["stamp", "Company stamp"],
  ["signature", "Authorized signature"],
];

type InspectorTab = "layout" | "style" | "header" | "table" | "text";

const SECTION_TO_PANEL: Record<string, InspectorTab> = {
  header: "header",
  sign: "header",
  details: "table",
  parties: "layout",
  items: "table",
  summary: "text",
  footer: "text",
};

const SECTION_PILLS: Array<{ id: string; label: string; tab: InspectorTab }> = [
  { id: "header", label: "Header & Logo", tab: "header" },
  { id: "details", label: "Details", tab: "table" },
  { id: "parties", label: "Bill / Ship To", tab: "layout" },
  { id: "items", label: "Items Table", tab: "table" },
  { id: "summary", label: "Summary & Text", tab: "text" },
  { id: "sign", label: "Stamp & e-Sign", tab: "header" },
  { id: "footer", label: "Footer", tab: "text" },
];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={css.group}>
      <legend className={css.groupTitle}>{title}</legend>
      <div className={css.groupBody}>{children}</div>
    </fieldset>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setText(value);
  }
  const valid = /^#[0-9a-fA-F]{6}$/.test(text);
  return (
    <Field label={label} error={valid ? undefined : "Use a colour like #1E3A8A."}>
      <div className={css.colorRow}>
        <input type="color" className={css.colorWell} aria-label={`${label} picker`} value={value} onChange={(e) => onChange(e.target.value)} />
        <TextInput
          className="mono"
          value={text}
          maxLength={7}
          onChange={(e) => {
            setText(e.target.value);
            if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onChange(e.target.value.toLowerCase());
          }}
        />
      </div>
      <div className={css.swatches} role="group" aria-label={`${label} presets`}>
        {SWATCHES.map((c) => (
          <button key={c} type="button" className={css.swatch} style={{ background: c }} aria-label={c} aria-pressed={value.toLowerCase() === c} onClick={() => onChange(c)} />
        ))}
      </div>
    </Field>
  );
}

function normalizeOptions(o: DesignOptions): DesignOptions {
  return {
    ...o,
    sectionOrder: o.sectionOrder && o.sectionOrder.length === 4 ? o.sectionOrder : [...DEFAULT_ORDER],
    stampSize: o.stampSize ?? "medium",
    signatureSize: o.signatureSize ?? "medium",
    signPlacement: o.signPlacement ?? "right",
    companyAlign: o.companyAlign ?? undefined,
    titleText: o.titleText ?? "",
    gstDisplay: o.gstDisplay ?? "columns",
    pageBackground: o.pageBackground ?? "white",
  };
}

/**
 * Canva-like visual studio: interactive section-selectable A4 canvas on the right, arranged layout,
 * styling, asset placement, and table controls on the left. Live rendered by the PDF engine.
 */
export function TemplateEditor({
  target,
  supplier,
  supplierId,
  assetVersion = 0,
  isDefault,
  canManage,
  onBack,
  onSave,
  onSaveAsCopy,
  onReset,
  onMakeDefault,
  onConfigureCompany,
  onSupplierChanged,
}: {
  target: EditorTarget;
  supplier?: Supplier | null;
  supplierId: string | null;
  assetVersion?: number;
  isDefault: boolean;
  canManage: boolean;
  onBack: (dirty: boolean) => void;
  onSave: (name: string, options: DesignOptions, makeDefault: boolean) => Promise<void>;
  onSaveAsCopy?: (name: string, options: DesignOptions) => Promise<void>;
  onReset: () => Promise<void>;
  onMakeDefault: () => Promise<void>;
  onConfigureCompany?: (baseKey: TemplateKey, name: string, options: DesignOptions) => void;
  onSupplierChanged?: () => void | Promise<unknown>;
}) {
  const { toast } = useToast();
  const initialOptions = normalizeOptions(target.kind === "new" ? target.initialOptions : target.options);
  const initialName = target.kind === "new" ? target.initialName : target.name;
  const baseKey = target.kind === "builtin" ? target.key : target.baseKey;

  const [draft, setDraft] = useState<DesignOptions>(initialOptions);
  const [name, setName] = useState<string>(initialName);
  const [panelTab, setPanelTab] = useState<InspectorTab>("layout");
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [zoom, setZoom] = useState<Zoom>("fit-width");
  const [scenario, setScenario] = useState<PreviewScenario>("intra");
  const [busy, setBusy] = useState<null | "save" | "default" | "reset" | "copy">(null);
  const [error, setError] = useState<string | null>(null);

  const [companyForm, setCompanyForm] = useState<SupplierForm>(() => (supplier ? supplierFormFromSupplier(supplier) : blankSupplier));
  const [syncedSupplierRev, setSyncedSupplierRev] = useState<string | undefined>(supplier?.updatedAt);
  const [companyErrors, setCompanyErrors] = useState<Record<string, string>>({});
  const [companyErrorMsg, setCompanyErrorMsg] = useState<string | null>(null);
  const [savingCompany, setSavingCompany] = useState(false);

  if (supplier && supplier.updatedAt !== syncedSupplierRev) {
    setSyncedSupplierRev(supplier.updatedAt);
    setCompanyForm(supplierFormFromSupplier(supplier));
  }

  const isNewCopy = target.kind === "new";
  const dirty = JSON.stringify(draft) !== JSON.stringify(initialOptions) || name.trim() !== initialName.trim();
  const preview = useTemplatePreview({ supplierId, key: baseKey, options: draft, scenario }, 220, assetVersion);

  async function saveCompanyText() {
    if (!supplier) return;
    const { errors, dueDays } = validateSupplierForm(companyForm);
    setCompanyErrors(errors);
    if (Object.keys(errors).length) {
      setCompanyErrorMsg(formatSupplierErrorsSummary(errors));
      return;
    }
    setSavingCompany(true);
    setCompanyErrorMsg(null);
    try {
      await catalogApi.updateSupplier(supplier.id, buildSupplierBody(companyForm, dueDays), supplier.isDefault);
      toast({ tone: "success", title: "Invoice text updated" });
      await onSupplierChanged?.();
    } catch (err) {
      const x = toApiError(err);
      setCompanyErrors(x.fieldErrors);
      const summary = Object.keys(x.fieldErrors).length ? formatSupplierErrorsSummary(x.fieldErrors) : null;
      setCompanyErrorMsg(summary ?? userMessage(x));
    } finally {
      setSavingCompany(false);
    }
  }

  const set = <K extends keyof DesignOptions>(k: K, v: DesignOptions[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setSection = (k: keyof DesignSections, v: boolean) => setDraft((d) => ({ ...d, sections: { ...d.sections, [k]: v } }));

  const seg = <K extends keyof DesignOptions>(k: K, label: string, options: Array<{ value: NonNullable<DesignOptions[K]> & string; label: string }>) => (
    <div className={css.control}>
      <span className={css.controlLabel}>{label}</span>
      <Segmented name={`${baseKey}-${k}`} label={label} options={options} value={(draft[k] ?? options[0]!.value) as NonNullable<DesignOptions[K]> & string} onChange={(v) => set(k, v as DesignOptions[K])} />
    </div>
  );

  const sectionOrder = draft.sectionOrder ?? DEFAULT_ORDER;
  const moveSection = (from: number, to: number) => {
    if (to < 0 || to >= sectionOrder.length || from === to) return;
    const next = [...sectionOrder];
    const [moved] = next.splice(from, 1);
    if (moved) {
      next.splice(to, 0, moved);
      set("sectionOrder", next);
    }
  };

  async function run(kind: "save" | "default" | "reset" | "copy", fn: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Could not save. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const trimmedName = name.trim() || initialName;
  const needsCompanyFirst = !supplierId;

  return (
    <div className={css.editor}>
      <div className={css.editorBar}>
        <Button variant="ghost" icon={ArrowLeft} onClick={() => onBack(dirty)}>
          Templates
        </Button>
        <div className={css.editorTitle}>
          {target.kind === "builtin" && !isNewCopy ? (
            <h2 className="type-heading">{target.name}</h2>
          ) : (
            <TextInput
              aria-label="Template name"
              className={css.nameInput}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {isDefault && (
            <Badge tone="brand">
              <Star aria-hidden="true" size={12} /> Default
            </Badge>
          )}
          {target.kind === "new" && target.fromProtected && <Badge tone="neutral">Copy of Default Template</Badge>}
          {dirty && <Badge tone="warning">Unsaved changes</Badge>}
        </div>

        {canManage && (
          <div className={css.editorActions}>
            <Button
              variant="ghost"
              icon={RotateCcw}
              disabled={!!busy || (!dirty && target.kind === "builtin" && !target.customized)}
              loading={busy === "reset"}
              onClick={() =>
                void run("reset", async () => {
                  const fresh = normalizeOptions(target.defaults);
                  setDraft(fresh);
                  if (target.kind === "builtin" && target.customized && supplierId) {
                    await onReset();
                  } else if (target.kind === "custom" && supplierId) {
                    await onReset();
                  }
                })
              }
            >
              Reset
            </Button>

            {needsCompanyFirst && onConfigureCompany ? (
              <Button onClick={() => onConfigureCompany(baseKey, trimmedName, draft)}>
                Continue to company details
              </Button>
            ) : (
              <>
                {onSaveAsCopy && target.kind !== "new" && (
                  <Button
                    variant="ghost"
                    icon={Copy}
                    disabled={!!busy || !supplierId}
                    loading={busy === "copy"}
                    onClick={() => void run("copy", () => onSaveAsCopy(`${trimmedName} (Copy)`, draft))}
                  >
                    Duplicate
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={!!busy || (!dirty && !isNewCopy) || !supplierId}
                  loading={busy === "save"}
                  onClick={() => void run("save", () => onSave(trimmedName, draft, false))}
                >
                  {isNewCopy ? "Save template" : "Save"}
                </Button>
                {!isDefault && (
                  <Button
                    disabled={!!busy || !supplierId}
                    loading={busy === "default"}
                    onClick={() =>
                      void run("default", () =>
                        dirty || isNewCopy || (target.kind === "builtin" && !target.customized)
                          ? onSave(trimmedName, draft, true)
                          : onMakeDefault(),
                      )
                    }
                  >
                    {dirty || isNewCopy ? "Save & set default" : "Set as default"}
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {target.kind === "new" && target.fromProtected && (
        <Alert tone="info">
          Default Template stays protected. Your customizations save as a separate personal template ({trimmedName}).
        </Alert>
      )}
      {needsCompanyFirst && (
        <Alert tone="info">
          You are designing with sample company data. Click &ldquo;Continue to company details&rdquo; above to enter your GSTIN &amp; branding and save this design for live invoices.
        </Alert>
      )}
      {error && (
        <Alert tone="danger" live>
          {error}
        </Alert>
      )}

      <div className={css.editorBody}>
        <aside className={css.controls} aria-label="Design controls">
          <div role="tablist" aria-label="Inspector categories" className={css.panelTabs}>
            {(
              [
                ["layout", "Layout"],
                ["style", "Style"],
                ["header", "Header"],
                ["table", "Table"],
                ["text", "Text"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={panelTab === id}
                className={css.panelTab}
                onClick={() => setPanelTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {panelTab === "layout" && (
            <>
              <Group title="Arrange sections (drag or reorder)">
                <ul className={css.orderList} aria-label="Invoice section order">
                  {sectionOrder.map((sec, idx) => (
                    <li
                      key={sec}
                      draggable={canManage}
                      data-dragging={dragIdx === idx ? "true" : undefined}
                      className={css.orderRow}
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null) moveSection(dragIdx, idx);
                        setDragIdx(null);
                      }}
                      onDragEnd={() => setDragIdx(null)}
                    >
                      <GripVertical aria-hidden="true" size={14} />
                      <span className={css.orderLabel}>{ORDER_LABELS[sec]}</span>
                      <span className={css.orderBtns}>
                        <IconButton icon={ArrowUp} size="sm" label={`Move ${ORDER_LABELS[sec]} up`} disabled={idx === 0} onClick={() => moveSection(idx, idx - 1)} />
                        <IconButton icon={ArrowDown} size="sm" label={`Move ${ORDER_LABELS[sec]} down`} disabled={idx === sectionOrder.length - 1} onClick={() => moveSection(idx, idx + 1)} />
                      </span>
                    </li>
                  ))}
                </ul>
              </Group>

              <Group title="Show or hide sections">
                {SECTION_LABELS.map(([k, label, hint]) => (
                  <Checkbox key={k} label={label} description={hint} checked={draft.sections[k]} onChange={(e) => setSection(k, e.target.checked)} />
                ))}
              </Group>
            </>
          )}

          {panelTab === "style" && (
            <>
              <Group title="Brand colours">
                <ColorField label="Primary colour" value={draft.primaryColor} onChange={(v) => set("primaryColor", v)} />
                <ColorField label="Secondary colour" value={draft.secondaryColor} onChange={(v) => set("secondaryColor", v)} />
              </Group>
              <Group title="Typography">
                <Field label="Font family">
                  <Select value={draft.fontFamily} onChange={(e) => set("fontFamily", e.target.value as FontKey)}>
                    {FONTS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {seg("fontSize", "Text size", [
                  { value: "small", label: "Small" },
                  { value: "medium", label: "Medium" },
                  { value: "large", label: "Large" },
                ])}
              </Group>
              <Group title="Page & borders">
                {seg("pageBackground", "Paper tint", [
                  { value: "white", label: "White" },
                  { value: "warm", label: "Warm" },
                  { value: "cool", label: "Cool" },
                ])}
                {seg("borderStyle", "Box borders", [
                  { value: "solid", label: "Solid" },
                  { value: "dashed", label: "Dashed" },
                  { value: "none", label: "None" },
                ])}
                {seg("corners", "Corners", [
                  { value: "square", label: "Square" },
                  { value: "rounded", label: "Rounded" },
                ])}
                {seg("density", "Spacing", [
                  { value: "compact", label: "Compact" },
                  { value: "comfortable", label: "Comfortable" },
                ])}
              </Group>
            </>
          )}

          {panelTab === "header" && (
            <>
              <Group title="Header & company logo">
                {seg("headerLayout", "Header layout", [
                  { value: "logo-left", label: "Logo left" },
                  { value: "logo-right", label: "Logo right" },
                  { value: "centered", label: "Centred" },
                  { value: "banner", label: "Banner" },
                ])}
                {seg("logoSize", "Logo size", [
                  { value: "small", label: "S" },
                  { value: "medium", label: "M" },
                  { value: "large", label: "L" },
                ])}
                {seg("divider", "Header divider", [
                  { value: "none", label: "None" },
                  { value: "thin", label: "Thin" },
                  { value: "thick", label: "Thick" },
                  { value: "double", label: "Double" },
                ])}
                <Field label="Company alignment" optional>
                  <Select
                    value={draft.companyAlign ?? ""}
                    onChange={(e) => set("companyAlign", (e.target.value || undefined) as DesignOptions["companyAlign"])}
                  >
                    <option value="">Follow header layout</option>
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </Select>
                </Field>
                <div className={css.assetStack}>
                  {supplier ? (
                    <SingleBrandingAsset
                      supplier={supplier}
                      kind="logo"
                      compact
                      disabled={!canManage}
                      onChanged={() => onSupplierChanged?.() ?? Promise.resolve()}
                      onUploaded={() => setSection("logo", true)}
                    />
                  ) : (
                    onConfigureCompany && (
                      <Button size="sm" variant="secondary" onClick={() => onConfigureCompany(baseKey, trimmedName, draft)}>
                        Enter company details to upload logo
                      </Button>
                    )
                  )}
                </div>
              </Group>

              <Group title="Invoice heading">
                <Field label="Custom title text" optional hint="Leave blank for Tax Invoice.">
                  <TextInput value={draft.titleText ?? ""} maxLength={40} placeholder="Tax Invoice" onChange={(e) => set("titleText", e.target.value)} />
                </Field>
                {seg("titleSize", "Title size", [
                  { value: "medium", label: "M" },
                  { value: "large", label: "L" },
                  { value: "xlarge", label: "XL" },
                ])}
                {seg("titleColor", "Title colour", [
                  { value: "primary", label: "Primary" },
                  { value: "dark", label: "Dark" },
                ])}
                {seg("titleCase", "Title casing", [
                  { value: "upper", label: "TAX INVOICE" },
                  { value: "title", label: "Tax Invoice" },
                ])}
              </Group>

              <Group title="Stamp & e-Signature">
                {seg("signPlacement", "Placement", [
                  { value: "right", label: "Right" },
                  { value: "split", label: "Split" },
                  { value: "left", label: "Left" },
                ])}
                {seg("stampSize", "Stamp size", [
                  { value: "small", label: "S" },
                  { value: "medium", label: "M" },
                  { value: "large", label: "L" },
                ])}
                {seg("signatureSize", "Signature size", [
                  { value: "small", label: "S" },
                  { value: "medium", label: "M" },
                  { value: "large", label: "L" },
                ])}
                <div className={css.assetStack}>
                  {supplier ? (
                    <>
                      <SingleBrandingAsset
                        supplier={supplier}
                        kind="stamp"
                        compact
                        disabled={!canManage}
                        onChanged={() => onSupplierChanged?.() ?? Promise.resolve()}
                        onUploaded={() => setSection("stamp", true)}
                      />
                      <SingleBrandingAsset
                        supplier={supplier}
                        kind="signature"
                        compact
                        disabled={!canManage}
                        onChanged={() => onSupplierChanged?.() ?? Promise.resolve()}
                        onUploaded={() => setSection("signature", true)}
                      />
                    </>
                  ) : (
                    onConfigureCompany && (
                      <Button size="sm" variant="secondary" onClick={() => onConfigureCompany(baseKey, trimmedName, draft)}>
                        Enter company details to upload stamp &amp; e-sign
                      </Button>
                    )
                  )}
                </div>
              </Group>
            </>
          )}

          {panelTab === "table" && (
            <>
              <Group title="Details & addresses">
                {seg("detailsStyle", "Invoice info strip", [
                  { value: "boxes", label: "Boxes" },
                  { value: "list", label: "List" },
                  { value: "bar", label: "Bar" },
                ])}
                {seg("partiesStyle", "Bill To / Ship To", [
                  { value: "boxed", label: "Boxed" },
                  { value: "open", label: "Open" },
                  { value: "cards", label: "Cards" },
                ])}
              </Group>
              <Group title="Items table & totals">
                {seg("tableHeader", "Table header", [
                  { value: "filled", label: "Filled" },
                  { value: "tinted", label: "Tinted" },
                  { value: "underline", label: "Underline" },
                  { value: "outline", label: "Outline" },
                ])}
                {seg("tableRows", "Row style", [
                  { value: "lines", label: "Lines" },
                  { value: "striped", label: "Striped" },
                  { value: "plain", label: "Plain" },
                ])}
                {seg("gstDisplay", "GST columns", [
                  { value: "columns", label: "CGST / SGST" },
                  { value: "combined", label: "Combined GST" },
                ])}
                {seg("totalsStyle", "Totals box", [
                  { value: "plain", label: "Plain" },
                  { value: "boxed", label: "Boxed" },
                  { value: "filled", label: "Filled" },
                ])}
              </Group>
              <Group title="Footer">
                <Field label="Footer note" optional hint="Replaces the default left note. Sync Billing attribution stays intact.">
                  <TextInput value={draft.footerText} maxLength={200} onChange={(e) => set("footerText", e.target.value)} />
                </Field>
                {seg("footerStyle", "Style", [
                  { value: "line", label: "Line" },
                  { value: "band", label: "Band" },
                  { value: "plain", label: "Plain" },
                ])}
                {seg("footerAlign", "Alignment", [
                  { value: "split", label: "Split" },
                  { value: "center", label: "Centred" },
                ])}
              </Group>
            </>
          )}

          {panelTab === "text" && (
            <>
              <Group title="Template headings & footer (live)">
                <Field label="Invoice heading" optional hint="Leave blank for Tax Invoice.">
                  <TextInput value={draft.titleText ?? ""} maxLength={40} placeholder="Tax Invoice" onChange={(e) => set("titleText", e.target.value)} />
                </Field>
                <Field label="Footer note" optional hint="Printed at the bottom of each page.">
                  <Textarea rows={2} value={draft.footerText} maxLength={200} onChange={(e) => set("footerText", e.target.value)} />
                </Field>
              </Group>

              <Group title="Company, terms & signatory text">
                {!supplier ? (
                  <>
                    <p className={css.notice}>Save your company details first to edit live header text, terms, notes, and signatory.</p>
                    {onConfigureCompany && (
                      <Button size="sm" variant="secondary" onClick={() => onConfigureCompany(baseKey, trimmedName, draft)}>
                        Enter company details
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <Field label="Display / trade name" optional error={companyErrors.tradeName}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.tradeName}
                        value={companyForm.tradeName}
                        onChange={(e) => setCompanyForm({ ...companyForm, tradeName: e.target.value })}
                      />
                    </Field>
                    <Field label="Legal name" error={companyErrors.legalName}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.legalName}
                        value={companyForm.legalName}
                        onChange={(e) => setCompanyForm({ ...companyForm, legalName: e.target.value })}
                      />
                    </Field>
                    <Field label="Address line 1" error={companyErrors.addressLine1}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.addressLine1}
                        value={companyForm.addressLine1}
                        onChange={(e) => setCompanyForm({ ...companyForm, addressLine1: e.target.value })}
                      />
                    </Field>
                    <Field label="Address line 2" optional error={companyErrors.addressLine2}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.addressLine2}
                        value={companyForm.addressLine2}
                        onChange={(e) => setCompanyForm({ ...companyForm, addressLine2: e.target.value })}
                      />
                    </Field>
                    <Field label="Phone" optional error={companyErrors.phone}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.phone}
                        value={companyForm.phone}
                        onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                      />
                    </Field>
                    <Field label="Email" optional error={companyErrors.email}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.email}
                        value={companyForm.email}
                        onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                      />
                    </Field>
                    <Field label="Website" optional error={companyErrors.website}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.website}
                        value={companyForm.website}
                        onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })}
                      />
                    </Field>
                    <Field label="Payment terms" optional error={companyErrors.paymentTerms}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.paymentTerms}
                        placeholder="e.g. Net 15"
                        value={companyForm.paymentTerms}
                        onChange={(e) => setCompanyForm({ ...companyForm, paymentTerms: e.target.value })}
                      />
                    </Field>
                    <Field label="Days until due" error={companyErrors.paymentDueDays}>
                      <TextInput
                        disabled={!canManage}
                        inputMode="numeric"
                        value={companyForm.paymentDueDays}
                        onChange={(e) => setCompanyForm({ ...companyForm, paymentDueDays: e.target.value })}
                      />
                    </Field>
                    <Field label="Authorized signatory" optional error={companyErrors.signatoryName}>
                      <TextInput
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.signatoryName}
                        value={companyForm.signatoryName}
                        onChange={(e) => setCompanyForm({ ...companyForm, signatoryName: e.target.value })}
                      />
                    </Field>
                    <Field label="Notes & payment instructions" optional error={companyErrors.invoiceNotes}>
                      <Textarea
                        rows={3}
                        disabled={!canManage}
                        maxLength={SUPPLIER_MAX_LEN.invoiceNotes}
                        value={companyForm.invoiceNotes}
                        onChange={(e) => setCompanyForm({ ...companyForm, invoiceNotes: e.target.value })}
                      />
                    </Field>
                    {companyErrorMsg && (
                      <Alert tone="danger" live>
                        {companyErrorMsg}
                      </Alert>
                    )}
                    {canManage && (
                      <Button size="sm" loading={savingCompany} onClick={() => void saveCompanyText()}>
                        Save invoice text
                      </Button>
                    )}
                  </>
                )}
              </Group>
            </>
          )}
        </aside>

        <section className={css.stage} aria-label="Interactive A4 canvas">
          <div className={css.stageBar}>
            <Segmented name={`${baseKey}-scenario`} label="Sample invoice" options={SCENARIOS} value={scenario} onChange={setScenario} />
            <ZoomControls zoom={zoom} onChange={setZoom} />
          </div>
          <div className={css.sectionPills} role="group" aria-label="Select invoice section">
            {SECTION_PILLS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={selectedSection === p.id}
                className={css.sectionPill}
                onClick={() => {
                  setSelectedSection(p.id);
                  setPanelTab(p.tab);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <PreviewNotice placeholders={preview.data?.placeholders ?? []} sampleCompany={preview.data?.sampleCompany ?? false} error={preview.error} />
          <div className={css.stageCanvas}>
            <InvoicePreview
              html={preview.data?.html ?? null}
              zoom={zoom}
              label={`${trimmedName} live canvas`}
              pageGuides
              updating={preview.updating}
              selectedSection={selectedSection}
              onSelectSection={(sec) => {
                setSelectedSection(sec);
                if (SECTION_TO_PANEL[sec]) setPanelTab(SECTION_TO_PANEL[sec]);
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

export function PreviewNotice({ placeholders, sampleCompany, error }: { placeholders: string[]; sampleCompany: boolean; error: string | null }) {
  if (error) {
    return (
      <Alert tone="danger" live>
        Preview could not be updated: {error}
      </Alert>
    );
  }
  const parts: string[] = ["Click any section on the A4 sheet to customize it · Sample customer & items"];
  if (sampleCompany) parts.push("sample company details (enter yours under Company details)");
  if (placeholders.length) parts.push(`placeholder ${placeholders.join(", ")} (upload in the Header tab)`);
  return <p className={css.notice}>{parts.join(" · ")}.</p>;
}
