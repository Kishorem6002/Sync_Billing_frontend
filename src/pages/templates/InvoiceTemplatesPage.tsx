import { ArrowLeft, Copy, Eye, Palette, Pencil, Plus, ShieldCheck, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { catalogApi } from "../../api/endpoints";
import { toApiError, userMessage } from "../../api/errors";
import type {
  CustomTemplate,
  DesignOptions,
  InvoiceTemplate,
  InvoiceTemplateKey,
  PreviewScenario,
  Supplier,
} from "../../api/types";
import { useCan } from "../../auth/session-context";
import { Alert } from "../../components/feedback/Alert";
import { ConfirmDialog } from "../../components/feedback/ConfirmDialog";
import { Dialog } from "../../components/feedback/Dialog";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonText } from "../../components/feedback/Skeleton";
import { useToast } from "../../components/feedback/toast-context";
import { Stack } from "../../components/layout/Layout";
import { PageContainer, PageHeader } from "../../components/layout/Page";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Choice";
import { Field } from "../../components/ui/Field";
import { TextInput } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Tabs } from "../../components/ui/Tabs";
import { useApi } from "../../lib/use-api";
import { CompanyDetailsPanel } from "../catalogue/CataloguePages";
import { InvoicePreview, ZoomControls } from "./InvoicePreview";
import { SCENARIOS, useTemplatePreview, type Zoom } from "./preview-data";
import { PreviewNotice, TemplateEditor, type EditorTarget } from "./TemplateEditor";
import css from "./templates.module.css";

const KEYS: InvoiceTemplateKey[] = ["classic", "modern", "corporate", "elegant", "bold"];
const isKey = (v: string | null): v is InvoiceTemplateKey => !!v && (KEYS as string[]).includes(v);

const ALL_SECTIONS = {
  logo: true,
  shipTo: true,
  hsn: true,
  amountInWords: true,
  notes: true,
  bankDetails: true,
  paymentDetails: true,
  stamp: true,
  signature: true,
};

const BUILT_IN_FALLBACK: Array<{ key: InvoiceTemplateKey; name: string; description: string; defaults: DesignOptions; protected: boolean }> = [
  {
    key: "classic",
    name: "Default Template",
    description: "Your preserved original tax invoice layout: boxed details, bordered addresses and a clean table header.",
    protected: true,
    defaults: {
      primaryColor: "#1f2937",
      secondaryColor: "#6b7280",
      fontFamily: "helvetica",
      fontSize: "medium",
      headerLayout: "logo-left",
      logoSize: "medium",
      titleSize: "large",
      titleColor: "dark",
      titleCase: "upper",
      detailsStyle: "boxes",
      partiesStyle: "boxed",
      tableHeader: "tinted",
      tableRows: "lines",
      borderStyle: "solid",
      corners: "square",
      divider: "thick",
      totalsStyle: "plain",
      density: "compact",
      sections: ALL_SECTIONS,
      footerText: "",
      footerStyle: "line",
      footerAlign: "split",
    },
  },
  {
    key: "modern",
    name: "Modern Minimal",
    description: "Open white layout, a single teal accent, light rules and generous spacing.",
    protected: false,
    defaults: {
      primaryColor: "#0f766e",
      secondaryColor: "#94a3b8",
      fontFamily: "trebuchet",
      fontSize: "medium",
      headerLayout: "logo-right",
      logoSize: "medium",
      titleSize: "xlarge",
      titleColor: "primary",
      titleCase: "title",
      detailsStyle: "list",
      partiesStyle: "open",
      tableHeader: "underline",
      tableRows: "plain",
      borderStyle: "none",
      corners: "rounded",
      divider: "none",
      totalsStyle: "plain",
      density: "comfortable",
      sections: ALL_SECTIONS,
      footerText: "",
      footerStyle: "plain",
      footerAlign: "center",
    },
  },
  {
    key: "corporate",
    name: "Corporate",
    description: "Formal navy banner header, structured detail bar and a solid table header.",
    protected: false,
    defaults: {
      primaryColor: "#1e3a8a",
      secondaryColor: "#64748b",
      fontFamily: "verdana",
      fontSize: "small",
      headerLayout: "banner",
      logoSize: "medium",
      titleSize: "large",
      titleColor: "primary",
      titleCase: "upper",
      detailsStyle: "bar",
      partiesStyle: "boxed",
      tableHeader: "filled",
      tableRows: "striped",
      borderStyle: "solid",
      corners: "square",
      divider: "thin",
      totalsStyle: "boxed",
      density: "compact",
      sections: ALL_SECTIONS,
      footerText: "",
      footerStyle: "band",
      footerAlign: "split",
    },
  },
  {
    key: "elegant",
    name: "Elegant",
    description: "Centred letterhead, serif typography, double rules and refined spacing.",
    protected: false,
    defaults: {
      primaryColor: "#7c2d12",
      secondaryColor: "#a8a29e",
      fontFamily: "palatino",
      fontSize: "medium",
      headerLayout: "centered",
      logoSize: "small",
      titleSize: "large",
      titleColor: "primary",
      titleCase: "upper",
      detailsStyle: "list",
      partiesStyle: "open",
      tableHeader: "outline",
      tableRows: "lines",
      borderStyle: "solid",
      corners: "square",
      divider: "double",
      totalsStyle: "plain",
      density: "comfortable",
      sections: ALL_SECTIONS,
      footerText: "",
      footerStyle: "line",
      footerAlign: "center",
    },
  },
  {
    key: "bold",
    name: "Bold Modern",
    description: "Strong colour blocks, a large title, filled totals and high visual hierarchy.",
    protected: false,
    defaults: {
      primaryColor: "#4338ca",
      secondaryColor: "#f59e0b",
      fontFamily: "helvetica",
      fontSize: "medium",
      headerLayout: "logo-left",
      logoSize: "large",
      titleSize: "xlarge",
      titleColor: "primary",
      titleCase: "upper",
      detailsStyle: "bar",
      partiesStyle: "cards",
      tableHeader: "filled",
      tableRows: "striped",
      borderStyle: "none",
      corners: "rounded",
      divider: "thick",
      totalsStyle: "filled",
      density: "comfortable",
      sections: ALL_SECTIONS,
      footerText: "",
      footerStyle: "band",
      footerAlign: "split",
    },
  },
];

interface PendingOnboardingSelection {
  baseKey: InvoiceTemplateKey;
  label: string;
  options?: DesignOptions;
  customName?: string;
}

type PreviewTarget =
  | { kind: "builtin"; key: InvoiceTemplateKey; name: string; description: string; options: DesignOptions; customized: boolean; protected: boolean }
  | { kind: "custom"; item: CustomTemplate };

/**
 * Invoice templates gallery, Canva-like visual editor, full preview, and unified company details.
 * Works both before and after company details exist: choosing or customizing a template before
 * entering company details carries the selection cleanly through onboarding and saves it on creation.
 */
export function InvoiceTemplatesPage() {
  const can = useCan();
  const manage = can("catalog:manage");
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const suppliersQ = useApi((signal) => catalogApi.suppliers({ signal }), []);
  const suppliers = suppliersQ.data?.items ?? [];
  const supplierParam = params.get("supplier");
  const supplier: Supplier | null = suppliers.find((s) => s.id === supplierParam) ?? suppliers.find((s) => s.isDefault) ?? suppliers[0] ?? null;
  const supplierId = supplier?.id ?? null;

  const templatesQ = useApi((signal) => (supplierId ? catalogApi.invoiceTemplates(supplierId, { signal }) : Promise.resolve(null)), [supplierId]);
  const list = templatesQ.data;
  const builtInTemplates: InvoiceTemplate[] =
    list?.templates ??
    BUILT_IN_FALLBACK.map((t) => ({
      ...t,
      options: t.defaults,
      customized: false,
      updatedAt: null,
    }));
  const customTemplates: CustomTemplate[] = list?.customTemplates ?? [];
  const defaultKey = list?.defaultKey ?? "classic";
  const defaultCustomId = list?.defaultCustomId ?? null;

  const tab = params.get("tab") === "company" ? "company" : "templates";
  const editParam = params.get("edit");
  const previewParam = params.get("preview");

  const [pendingSelection, setPendingSelection] = useState<PendingOnboardingSelection | null>(null);
  const [newEditorDraft, setNewEditorDraft] = useState<{ baseKey: InvoiceTemplateKey; name: string; options: DesignOptions; fromProtected?: boolean } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<CustomTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomTemplate | null>(null);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [assetVersion, setAssetVersion] = useState(0);

  const refreshSupplierAssets = async () => {
    await suppliersQ.reload();
    setAssetVersion((v) => v + 1);
  };

  const go = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    setParams(p);
  };

  function startCustomizeBuiltIn(t: InvoiceTemplate) {
    if (t.protected) {
      setNewEditorDraft({
        baseKey: t.key,
        name: `${t.name} (Copy)`,
        options: t.options,
        fromProtected: true,
      });
      go({ preview: null, edit: "new" });
    } else {
      setNewEditorDraft(null);
      go({ preview: null, edit: t.key });
    }
  }

  async function saveEditor(name: string, options: DesignOptions, asDefault: boolean, target: EditorTarget) {
    if (!supplierId) return;
    try {
      if (target.kind === "new") {
        const created = await catalogApi.createCustomTemplate(supplierId, {
          name,
          baseKey: target.baseKey,
          options,
          makeDefault: asDefault,
        });
        setNewEditorDraft(null);
        await templatesQ.reload();
        go({ edit: `custom:${created.id}` });
        toast({ tone: "success", title: asDefault ? `${created.name} saved and set as default` : `${created.name} saved` });
        return;
      }
      if (target.kind === "custom") {
        await catalogApi.updateCustomTemplate(supplierId, target.id, { name, options });
        if (asDefault) await catalogApi.setDefaultCustomTemplate(supplierId, target.id);
        await templatesQ.reload();
        toast({ tone: "success", title: asDefault ? `${name} saved and set as default` : `${name} saved` });
        return;
      }
      await catalogApi.saveInvoiceTemplate(supplierId, target.key, options);
      if (asDefault) await catalogApi.setDefaultInvoiceTemplate(supplierId, target.key);
      await templatesQ.reload();
      toast({ tone: "success", title: asDefault ? "Saved and set as default" : "Template saved" });
    } catch (e) {
      throw new Error(userMessage(toApiError(e)));
    }
  }

  async function saveAsDuplicate(name: string, options: DesignOptions, baseKey: InvoiceTemplateKey) {
    if (!supplierId) return;
    const created = await catalogApi.createCustomTemplate(supplierId, { name, baseKey, options, makeDefault: false });
    await templatesQ.reload();
    go({ edit: `custom:${created.id}` });
    toast({ tone: "success", title: `Created copy "${created.name}"` });
  }

  async function resetEditor(target: EditorTarget) {
    if (!supplierId) return;
    try {
      if (target.kind === "custom") await catalogApi.updateCustomTemplate(supplierId, target.id, { resetToDefaults: true });
      else if (target.kind === "builtin") await catalogApi.resetInvoiceTemplate(supplierId, target.key);
    } catch (e) {
      throw new Error(userMessage(toApiError(e)));
    }
    toast({ tone: "success", title: "Template reset to starter defaults" });
    await templatesQ.reload();
  }

  async function makeBuiltInDefault(t: InvoiceTemplate) {
    if (!supplierId) {
      setPendingSelection({ baseKey: t.key, label: t.name });
      go({ preview: null, edit: null, tab: "company" });
      return;
    }
    try {
      await catalogApi.setDefaultInvoiceTemplate(supplierId, t.key);
    } catch (e) {
      toast({ tone: "danger", title: "Could not set default template", description: userMessage(toApiError(e)) });
      return;
    }
    toast({ tone: "success", title: `${t.name} is now your default template` });
    await templatesQ.reload();
  }

  async function makeCustomDefault(c: CustomTemplate) {
    if (!supplierId) return;
    try {
      await catalogApi.setDefaultCustomTemplate(supplierId, c.id);
    } catch (e) {
      toast({ tone: "danger", title: "Could not set default template", description: userMessage(toApiError(e)) });
      return;
    }
    toast({ tone: "success", title: `${c.name} is now your default template` });
    await templatesQ.reload();
  }

  async function handleDuplicateFromGallery(payload: { baseKey?: InvoiceTemplateKey; customId?: string; name?: string }) {
    if (!supplierId) return;
    try {
      const created = await catalogApi.duplicateTemplate(supplierId, payload);
      await templatesQ.reload();
      toast({ tone: "success", title: `Created "${created.name}"` });
      go({ edit: `custom:${created.id}` });
    } catch (e) {
      toast({ tone: "danger", title: "Could not duplicate template", description: userMessage(toApiError(e)) });
    }
  }

  async function handleCompanySaved(saved: Supplier) {
    if (pendingSelection) {
      try {
        if (pendingSelection.options && pendingSelection.customName) {
          await catalogApi.createCustomTemplate(saved.id, {
            name: pendingSelection.customName,
            baseKey: pendingSelection.baseKey,
            options: pendingSelection.options,
            makeDefault: true,
          });
          toast({
            tone: "success",
            title: `${saved.legalName} saved`,
            description: `Custom template "${pendingSelection.customName}" saved and activated as default.`,
          });
        } else {
          await catalogApi.setDefaultInvoiceTemplate(saved.id, pendingSelection.baseKey);
          toast({
            tone: "success",
            title: `${saved.legalName} saved`,
            description: `${pendingSelection.label} selected as default template.`,
          });
        }
      } catch (e) {
        toast({ tone: "warning", title: `${saved.legalName} saved`, description: userMessage(toApiError(e)) });
      }
      setPendingSelection(null);
      setNewEditorDraft(null);
      await suppliersQ.reload();
      go({ supplier: saved.id, tab: null, edit: null, preview: null });
      return;
    }
    toast({ tone: "success", title: `${saved.legalName} saved`, description: "Every template uses these details." });
    go({ supplier: saved.id });
    await suppliersQ.reload();
  }

  // Resolve active editor target cleanly (supports built-ins, custom UUIDs, and onboarding new copies)
  let editorTarget: EditorTarget | null = null;
  let editorIsDefault = false;
  if (editParam === "new" && newEditorDraft) {
    editorTarget = {
      kind: "new",
      baseKey: newEditorDraft.baseKey,
      initialName: newEditorDraft.name,
      defaults: BUILT_IN_FALLBACK.find((b) => b.key === newEditorDraft.baseKey)?.defaults ?? BUILT_IN_FALLBACK[0]!.defaults,
      initialOptions: newEditorDraft.options,
      fromProtected: newEditorDraft.fromProtected,
    };
  } else if (editParam?.startsWith("custom:")) {
    const cid = editParam.slice("custom:".length);
    const found = customTemplates.find((c) => c.id === cid);
    if (found) {
      editorTarget = {
        kind: "custom",
        id: found.id,
        baseKey: found.baseKey,
        name: found.name,
        defaults: builtInTemplates.find((b) => b.key === found.baseKey)?.defaults ?? BUILT_IN_FALLBACK[0]!.defaults,
        options: found.options,
      };
      editorIsDefault = defaultCustomId === found.id;
    }
  } else if (isKey(editParam)) {
    const found = builtInTemplates.find((b) => b.key === editParam);
    if (found) {
      editorTarget = found.protected
        ? {
            kind: "new",
            baseKey: found.key,
            initialName: `${found.name} (Copy)`,
            defaults: found.defaults,
            initialOptions: found.options,
            fromProtected: true,
          }
        : {
            kind: "builtin",
            key: found.key,
            name: found.name,
            defaults: found.defaults,
            options: found.options,
            customized: found.customized,
            protected: found.protected,
          };
      editorIsDefault = !found.protected && !defaultCustomId && defaultKey === found.key;
    }
  }

  // Resolve full preview target cleanly (works even when supplierId is null!)
  let previewTarget: PreviewTarget | null = null;
  let previewIsDefault = false;
  if (previewParam?.startsWith("custom:")) {
    const cid = previewParam.slice("custom:".length);
    const found = customTemplates.find((c) => c.id === cid);
    if (found) {
      previewTarget = { kind: "custom", item: found };
      previewIsDefault = defaultCustomId === found.id;
    }
  } else if (isKey(previewParam)) {
    const found = builtInTemplates.find((b) => b.key === previewParam);
    if (found) {
      previewTarget = {
        kind: "builtin",
        key: found.key,
        name: found.name,
        description: found.description,
        options: found.options,
        customized: found.customized,
        protected: found.protected,
      };
      previewIsDefault = !!supplierId && !defaultCustomId && defaultKey === found.key;
    }
  }

  const supplierPicker =
    suppliers.length > 1 ? (
      <Select aria-label="Company" value={supplierId ?? ""} onChange={(e) => go({ supplier: e.target.value, edit: null, preview: null })}>
        {suppliers.map((s) => (
          <option key={s.id} value={s.id}>
            {s.tradeName || s.legalName}
            {s.isDefault ? " (default)" : ""}
          </option>
        ))}
      </Select>
    ) : null;

  if (editorTarget) {
    const activeTarget = editorTarget;
    return (
      <PageContainer>
        <TemplateEditor
          key={`${supplierId ?? "none"}:${editParam}`}
          target={activeTarget}
          supplier={supplier ?? null}
          supplierId={supplierId}
          assetVersion={assetVersion}
          isDefault={editorIsDefault}
          canManage={manage}
          onBack={(dirty) => (dirty ? setLeaveConfirm(true) : (setNewEditorDraft(null), go({ edit: null })))}
          onSave={(n, opts, asDefault) => saveEditor(n, opts, asDefault, activeTarget)}
          onSaveAsCopy={supplierId ? (n, opts) => saveAsDuplicate(n, opts, activeTarget.kind === "builtin" ? activeTarget.key : activeTarget.baseKey) : undefined}
          onReset={() => resetEditor(activeTarget)}
          onMakeDefault={async () => {
            if (activeTarget.kind === "custom") {
              const found = customTemplates.find((c) => c.id === activeTarget.id);
              if (found) await makeCustomDefault(found);
            } else if (activeTarget.kind === "builtin") {
              const found = builtInTemplates.find((b) => b.key === activeTarget.key);
              if (found) await makeBuiltInDefault(found);
            }
          }}
          onConfigureCompany={(baseKey, customName, opts) => {
            setPendingSelection({ baseKey, label: customName, customName, options: opts });
            go({ edit: null, preview: null, tab: "company" });
          }}
          onSupplierChanged={refreshSupplierAssets}
        />
        <ConfirmDialog
          open={leaveConfirm}
          onClose={() => setLeaveConfirm(false)}
          tone="danger"
          title="Discard unsaved changes?"
          description="Your changes to this template have not been saved."
          confirmLabel="Discard changes"
          onConfirm={async () => {
            setLeaveConfirm(false);
            setNewEditorDraft(null);
            go({ edit: null });
          }}
        />
      </PageContainer>
    );
  }

  if (previewTarget) {
    const pt = previewTarget;
    return (
      <PageContainer>
        <FullPreview
          target={pt}
          supplierId={supplierId}
          isDefault={previewIsDefault}
          canManage={manage}
          hasCompany={!!supplierId}
          onBack={() => go({ preview: null })}
          onCustomize={() => {
            if (pt.kind === "custom") go({ preview: null, edit: `custom:${pt.item.id}` });
            else {
              const built = builtInTemplates.find((b) => b.key === pt.key);
              if (built) startCustomizeBuiltIn(built);
            }
          }}
          onMakeDefault={() => {
            if (pt.kind === "custom") return makeCustomDefault(pt.item);
            const built = builtInTemplates.find((b) => b.key === pt.key);
            return built ? makeBuiltInDefault(built) : Promise.resolve();
          }}
        />
      </PageContainer>
    );
  }

  const loading = suppliersQ.loading && !suppliersQ.data;
  return (
    <PageContainer>
      <PageHeader
        title="Invoice templates"
        description="Choose a layout, customize designs visually on an A4 canvas, and configure shared company details. Generated PDFs use the exact same design engine."
        actions={
          <>
            {supplierPicker}
            {manage && (
              <Button icon={Plus} onClick={() => setCreateOpen(true)}>
                Create your own
              </Button>
            )}
          </>
        }
      />
      {suppliersQ.error && <ErrorState error={suppliersQ.error} onRetry={suppliersQ.reload} />}
      {loading ? (
        <SkeletonText lines={6} />
      ) : (
        <Tabs
          label="Invoice template sections"
          value={tab}
          onValueChange={(id) => go({ tab: id === "company" ? "company" : null })}
          items={[
            {
              id: "templates",
              label: "Templates",
              content: (
                <div className={css.galleryWrap}>
                  {!supplier && (
                    <Alert tone="info">
                      Previewing with sample company details. Select or customize any template below, or{" "}
                      <button type="button" className={css.inlineLink} onClick={() => go({ tab: "company" })}>
                        enter your company details
                      </button>{" "}
                      so previews and issued invoices use your logo, GSTIN, and stamp.
                    </Alert>
                  )}
                  {templatesQ.error && <ErrorState error={templatesQ.error} onRetry={templatesQ.reload} />}

                  {supplier && (
                    <section className={css.sectionBlock} aria-label="My custom templates">
                      <div className={css.sectionHeadingRow}>
                        <h2 className="type-heading">My custom templates</h2>
                      </div>
                      <ul className={css.gallery}>
                        {customTemplates.map((c) => {
                          const isDef = defaultCustomId === c.id;
                          return (
                            <li key={c.id} className={css.card} data-selected={isDef || undefined}>
                              <button type="button" className={css.thumbButton} onClick={() => go({ preview: `custom:${c.id}` })} aria-label={`Preview ${c.name}`}>
                                <Thumbnail templateKey={c.baseKey} options={c.options} supplierId={supplierId} name={c.name} />
                              </button>
                              <div className={css.cardBody}>
                                <div className={css.cardTitleRow}>
                                  <h3 className={css.cardTitle}>{c.name}</h3>
                                  {isDef && (
                                    <Badge tone="brand">
                                      <Star aria-hidden="true" size={12} /> Default
                                    </Badge>
                                  )}
                                  <Badge tone="neutral">{builtInTemplates.find((b) => b.key === c.baseKey)?.name ?? c.baseKey}</Badge>
                                </div>
                                <div className={css.cardActions}>
                                  <Button size="sm" variant="secondary" icon={Eye} onClick={() => go({ preview: `custom:${c.id}` })}>
                                    Preview
                                  </Button>
                                  {manage && (
                                    <>
                                      <Button size="sm" variant="secondary" icon={Palette} onClick={() => go({ edit: `custom:${c.id}` })}>
                                        Edit
                                      </Button>
                                      <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setRenameTarget(c)}>
                                        Rename
                                      </Button>
                                      <Button size="sm" variant="ghost" icon={Copy} onClick={() => void handleDuplicateFromGallery({ customId: c.id })}>
                                        Duplicate
                                      </Button>
                                      {!isDef && (
                                        <Button size="sm" variant="ghost" icon={Star} onClick={() => void makeCustomDefault(c)}>
                                          Use template
                                        </Button>
                                      )}
                                      <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setDeleteTarget(c)}>
                                        Delete
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                        {manage && (
                          <li>
                            <button type="button" className={css.createCard} onClick={() => setCreateOpen(true)}>
                              <Plus size={28} aria-hidden="true" />
                              <strong style={{ color: "var(--text-heading)" }}>Create your own</strong>
                              <span style={{ fontSize: "0.8125rem" }}>Start from Default Template or any layout and customize colors, sections, tables, and stamp placement.</span>
                            </button>
                          </li>
                        )}
                      </ul>
                    </section>
                  )}

                  <section className={css.sectionBlock} aria-label="Built-in templates">
                    <div className={css.sectionHeadingRow}>
                      <h2 className="type-heading">Starter templates</h2>
                    </div>
                    <ul className={css.gallery} aria-label="Starter invoice templates">
                      {builtInTemplates.map((t) => {
                        const isDef = !!supplier && !defaultCustomId && t.key === defaultKey;
                        return (
                          <li key={t.key} className={css.card} data-selected={isDef || undefined}>
                            <button type="button" className={css.thumbButton} onClick={() => go({ preview: t.key })} aria-label={`Preview ${t.name}`}>
                              <Thumbnail templateKey={t.key} options={t.options} supplierId={supplierId} name={t.name} />
                            </button>
                            <div className={css.cardBody}>
                              <div className={css.cardTitleRow}>
                                <h3 className={css.cardTitle}>{t.name}</h3>
                                {isDef && (
                                  <Badge tone="brand">
                                    <Star aria-hidden="true" size={12} /> Default
                                  </Badge>
                                )}
                                {t.protected && (
                                  <Badge tone="neutral">
                                    <ShieldCheck aria-hidden="true" size={12} /> Protected original
                                  </Badge>
                                )}
                                {t.customized && !t.protected && <Badge tone="neutral">Customised</Badge>}
                              </div>
                              <p className={css.cardText}>{t.description}</p>
                              <div className={css.cardActions}>
                                <Button size="sm" variant="secondary" icon={Eye} onClick={() => go({ preview: t.key })}>
                                  Preview
                                </Button>
                                {manage && (
                                  <Button size="sm" variant="secondary" icon={Palette} onClick={() => startCustomizeBuiltIn(t)}>
                                    {t.protected ? "Customize copy" : "Customise"}
                                  </Button>
                                )}
                                {manage && !isDef && (
                                  <Button size="sm" variant="ghost" icon={Star} onClick={() => void makeBuiltInDefault(t)}>
                                    {supplierId ? "Use template" : "Select & enter company details"}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                </div>
              ),
            },
            {
              id: "company",
              label: "Company details",
              content: (
                <Stack gap={4}>
                  {pendingSelection && (
                    <Alert tone="info">
                      Selected design: <strong>{pendingSelection.label}</strong>. Complete and save your company details below to apply this design and start issuing invoices.
                    </Alert>
                  )}
                  <CompanyDetailsPanel
                    supplier={supplier}
                    hasAnySupplier={suppliers.length > 0}
                    canManage={manage}
                    onSaved={(saved) => void handleCompanySaved(saved)}
                    onAssetsChanged={() => void refreshSupplierAssets()}
                  />
                </Stack>
              ),
            },
          ]}
        />
      )}

      <CreateTemplateDialog
        open={createOpen}
        templates={builtInTemplates}
        onClose={() => setCreateOpen(false)}
        onCreate={(baseKey, name) => {
          const base = builtInTemplates.find((b) => b.key === baseKey) ?? builtInTemplates[0]!;
          setCreateOpen(false);
          setNewEditorDraft({
            baseKey,
            name,
            options: base.options,
            fromProtected: base.protected,
          });
          go({ edit: "new", preview: null });
        }}
      />

      <RenameTemplateDialog
        target={renameTarget}
        onClose={() => setRenameTarget(null)}
        onRename={async (newName) => {
          if (!supplierId || !renameTarget) return;
          await catalogApi.updateCustomTemplate(supplierId, renameTarget.id, { name: newName });
          await templatesQ.reload();
          toast({ tone: "success", title: `Renamed to "${newName}"` });
          setRenameTarget(null);
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        tone="danger"
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : "Delete template?"}
        description="Invoices already issued with this design keep their frozen snapshot. If it was your default, your company will revert to Default Template."
        confirmLabel="Delete template"
        onConfirm={async () => {
          if (!supplierId || !deleteTarget) return;
          await catalogApi.deleteCustomTemplate(supplierId, deleteTarget.id);
          await templatesQ.reload();
          toast({ tone: "success", title: `Deleted "${deleteTarget.name}"` });
          setDeleteTarget(null);
        }}
      />
    </PageContainer>
  );
}

// ---------------------------------------------------------------------------

function Thumbnail({ templateKey, options, supplierId, name }: { templateKey: InvoiceTemplateKey; options: Partial<DesignOptions>; supplierId: string | null; name: string }) {
  const p = useTemplatePreview({ supplierId, key: templateKey, options, scenario: "intra" }, 0);
  return (
    <div className={css.thumb}>
      <InvoicePreview html={p.data?.html ?? null} zoom="fit-width" label={`${name} thumbnail`} thumbnail />
    </div>
  );
}

function FullPreview({
  target,
  supplierId,
  isDefault,
  canManage,
  hasCompany,
  onBack,
  onCustomize,
  onMakeDefault,
}: {
  target: PreviewTarget;
  supplierId: string | null;
  isDefault: boolean;
  canManage: boolean;
  hasCompany: boolean;
  onBack: () => void;
  onCustomize: () => void;
  onMakeDefault: () => Promise<void>;
}) {
  const [zoom, setZoom] = useState<Zoom>("fit-page");
  const [scenario, setScenario] = useState<PreviewScenario>("intra");
  const key = target.kind === "custom" ? target.item.baseKey : target.key;
  const options = target.kind === "custom" ? target.item.options : target.options;
  const name = target.kind === "custom" ? target.item.name : target.name;
  const p = useTemplatePreview({ supplierId, key, options, scenario });
  return (
    <div className={css.editor}>
      <div className={css.editorBar}>
        <Button variant="ghost" icon={ArrowLeft} onClick={onBack}>
          Templates
        </Button>
        <div className={css.editorTitle}>
          <h2 className="type-heading">{name}</h2>
          {isDefault && (
            <Badge tone="brand">
              <Star aria-hidden="true" size={12} /> Default
            </Badge>
          )}
          {target.kind === "builtin" && target.protected && (
            <Badge tone="neutral">
              <ShieldCheck aria-hidden="true" size={12} /> Protected original
            </Badge>
          )}
          {target.kind === "builtin" && target.customized && !target.protected && <Badge tone="neutral">Customised</Badge>}
        </div>
        {canManage && (
          <div className={css.editorActions}>
            <Button variant="secondary" icon={Palette} onClick={onCustomize}>
              {target.kind === "builtin" && target.protected ? "Customize copy" : "Customise"}
            </Button>
            {!isDefault && (
              <Button icon={Star} onClick={() => void onMakeDefault()}>
                {hasCompany ? "Use as default" : "Select & enter company details"}
              </Button>
            )}
          </div>
        )}
      </div>
      <section className={css.stage} aria-label="Full preview">
        <div className={css.stageBar}>
          <Segmented name="preview-scenario" label="Sample invoice" options={SCENARIOS} value={scenario} onChange={setScenario} />
          <ZoomControls zoom={zoom} onChange={setZoom} />
        </div>
        <PreviewNotice placeholders={p.data?.placeholders ?? []} sampleCompany={p.data?.sampleCompany ?? false} error={p.error} />
        <div className={css.stageCanvas}>
          <InvoicePreview html={p.data?.html ?? null} zoom={zoom} label={`${name} full preview`} pageGuides updating={p.updating} />
        </div>
      </section>
    </div>
  );
}

function CreateTemplateDialog({
  open,
  templates,
  onClose,
  onCreate,
}: {
  open: boolean;
  templates: InvoiceTemplate[];
  onClose: () => void;
  onCreate: (baseKey: InvoiceTemplateKey, name: string) => void;
}) {
  const [name, setName] = useState("My Custom Invoice");
  const [baseKey, setBaseKey] = useState<InvoiceTemplateKey>("classic");
  const [err, setErr] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create custom invoice template"
      description="Start from your Default Template or another layout, then customize colors, sections, table styling, and stamp placement."
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              const trimmed = name.trim();
              if (!trimmed) {
                setErr("Enter a template name.");
                return;
              }
              setErr(null);
              onCreate(baseKey, trimmed);
            }}
          >
            Open in designer
          </Button>
        </>
      }
    >
      <Stack gap={4}>
        <Field label="Template name" error={err ?? undefined}>
          <TextInput value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Starting layout">
          <Select value={baseKey} onChange={(e) => setBaseKey(e.target.value as InvoiceTemplateKey)}>
            {templates.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
      </Stack>
    </Dialog>
  );
}

function RenameTemplateDialog({
  target,
  onClose,
  onRename,
}: {
  target: CustomTemplate | null;
  onClose: () => void;
  onRename: (name: string) => Promise<void>;
}) {
  if (!target) return null;
  return <RenameDialogBody key={target.id} target={target} onClose={onClose} onRename={onRename} />;
}

function RenameDialogBody({
  target,
  onClose,
  onRename,
}: {
  target: CustomTemplate;
  onClose: () => void;
  onRename: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(target.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      title={`Rename "${target.name}"`}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy}
            onClick={async () => {
              const trimmed = name.trim();
              if (!trimmed) {
                setError("Enter a name.");
                return;
              }
              setBusy(true);
              setError(null);
              try {
                await onRename(trimmed);
              } catch (e) {
                setError(userMessage(toApiError(e)));
                setBusy(false);
              }
            }}
          >
            Rename
          </Button>
        </>
      }
    >
      <Field label="New template name" error={error ?? undefined}>
        <TextInput value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      </Field>
    </Dialog>
  );
}
