import { ArrowRight, Download, Ellipsis, FileText, Moon, Plus, Receipt, RefreshCw, Search, Sun, Monitor, CircleX, SearchX } from "lucide-react";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog } from "../components/feedback/Dialog";
import { EmptyState } from "../components/feedback/EmptyState";
import { Skeleton, SkeletonText } from "../components/feedback/Skeleton";
import { useToast } from "../components/feedback/toast-context";
import { Container, Grid, Inline, SkipLink, Stack } from "../components/layout/Layout";
import { Badge } from "../components/ui/Badge";
import { Button, IconButton } from "../components/ui/Button";
import { Card, CardBody, CardFooter, CardHeader } from "../components/ui/Card";
import { Checkbox } from "../components/ui/Checkbox";
import { Dropdown } from "../components/ui/Dropdown";
import { Field } from "../components/ui/Field";
import { TextInput, Textarea } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Tabs } from "../components/ui/Tabs";
import { AppTile } from "../components/ui/Tile";
import { useTheme, type ThemePreference } from "../theme/theme-context";
import styles from "./FoundationsPreview.module.css";

/**
 * Stage 1 review surface. Shows every token and foundational component in the current theme.
 * Contains no API calls and no business records; labels only illustrate component states.
 */
export function FoundationsPreview() {
  return (
    <>
      <SkipLink />
      <PreviewHeader />
      <Container as="main" id="main" className={styles.main}>
        <Stack gap={12}>
          <Stack gap={2} className={styles.measure}>
            <p className="type-eyebrow">Stage 1</p>
            <h1 className="type-title">Foundations preview</h1>
            <p className="type-body">
              Official EFIQ tokens, both themes and the foundational components. Use the theme switch above, Tab through the page and turn on reduced motion in
              your system settings to review each state.
            </p>
          </Stack>
          <ColourSection />
          <TypeSection />
          <ButtonSection />
          <FormSection />
          <BadgeSection />
          <CardSection />
          <TabsSection />
          <OverlaySection />
          <LoadingSection />
          <EmptySection />
        </Stack>
      </Container>
    </>
  );
}

function PreviewHeader() {
  const { preference, setPreference } = useTheme();
  const options: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <div className={styles.brand}>
          <AppTile app="billing" icon={Receipt} size="sm" />
          <div>
            <p className={styles.brandName}>Sync Billing</p>
            <p className={styles.brandSub}>EFIQ Solutions</p>
          </div>
        </div>
        <Inline gap={1} role="group" aria-label="Theme">
          {options.map((o) => (
            <Button key={o.value} size="sm" variant={preference === o.value ? "primary" : "ghost"} icon={o.icon} aria-pressed={preference === o.value} onClick={() => setPreference(o.value)}>
              {o.label}
            </Button>
          ))}
        </Inline>
      </div>
    </header>
  );
}

function Section({ id, title, description, children }: { id: string; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 id={`${id}-title`} className="type-heading">
          {title}
        </h2>
        {description && <p className="type-meta">{description}</p>}
      </div>
      {children}
    </section>
  );
}

const SWATCHES: Array<[string, string]> = [
  ["--ink-25", "Page"],
  ["--surface", "Surface"],
  ["--ink-50", "Muted"],
  ["--ink-200", "Hairline"],
  ["--ink-500", "Meta text"],
  ["--ink-700", "Body text"],
  ["--ink-900", "Headings"],
  ["--graphite", "Primary button"],
  ["--brand-600", "Brand accent"],
  ["--brand-700", "Links"],
  ["--app-billing", "Billing tile only"],
  ["--success", "Success"],
  ["--warning", "Warning"],
  ["--danger", "Danger"],
];

function ColourSection() {
  return (
    <Section id="colour" title="Colour" description="Official tokens. Values switch with the theme.">
      <div className={styles.swatches}>
        {SWATCHES.map(([token, use]) => (
          <div key={token} className={styles.swatch}>
            <div className={styles.chip} style={{ "--c": `var(${token})` } as CSSProperties} />
            <p className={styles.swatchText}>
              <b>{use}</b>
              <code>{token}</code>
            </p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function TypeSection() {
  return (
    <Section id="type" title="Typography" description="Manrope 400 to 800. Mono only for technical labels.">
      <Card>
        <Stack gap={3}>
          <p className="type-eyebrow">Eyebrow</p>
          <p className="type-title">Page title, 24px / 600</p>
          <p className="type-heading">Card heading, 18px / 600</p>
          <p className="type-body">Body copy, 16px with a 1.65 line height, in ink-600 for card text and ink-700 for page text.</p>
          <p className="type-label">Label, 14px / 600</p>
          <p className="type-meta">Meta text, 14px in ink-500</p>
          <p className="type-caption">Caption, 12px in ink-500</p>
          <p>
            <span className="mono">EFIQ/2627/00001</span> <span className="type-meta">technical label in mono</span>
          </p>
          <p className="num">Tabular figures: 1,234.50 / 98,765.00</p>
          <p>
            <a className="link" href="#type">
              Text link in brand-700
            </a>
          </p>
        </Stack>
      </Card>
    </Section>
  );
}

function ButtonSection() {
  const [busy, setBusy] = useState(false);
  return (
    <Section id="buttons" title="Buttons" description="Primary is graphite. Brand is reserved for the one most important action. Danger only behind a confirmation.">
      <Card>
        <Stack gap={5}>
          <Inline gap={2}>
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="brand">Brand</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
          </Inline>
          <Inline gap={2} align="center">
            <Button size="sm" icon={Plus}>
              Small
            </Button>
            <Button icon={Download}>Medium</Button>
            <Button size="lg" trailingIcon={ArrowRight}>
              Large
            </Button>
          </Inline>
          <Inline gap={2} align="center">
            <Button
              loading={busy}
              icon={RefreshCw}
              onClick={() => {
                setBusy(true);
                window.setTimeout(() => setBusy(false), 1500);
              }}
            >
              {busy ? "Working" : "Show busy state"}
            </Button>
            <Button disabled>Disabled</Button>
            <IconButton icon={RefreshCw} label="Refresh" />
            <IconButton icon={Ellipsis} label="More actions" />
          </Inline>
          <Inline gap={2} collapse>
            <Button variant="secondary">Stacks on phones</Button>
            <Button>Full width below 640px</Button>
          </Inline>
        </Stack>
      </Card>
    </Section>
  );
}

function FormSection() {
  const [all, setAll] = useState<boolean[]>([true, false, false]);
  const checked = all.filter(Boolean).length;
  return (
    <Section id="forms" title="Forms" description="Labels, hints and errors are wired to the control for screen readers.">
      <Card>
        <Stack gap={6}>
          <div className={styles.formGrid}>
            <Field label="Email" hint="Use your work address.">
              <TextInput type="email" autoComplete="email" placeholder="name@company.com" />
            </Field>
            <Field label="Reason" error="Enter at least 3 characters.">
              <TextInput defaultValue="ab" />
            </Field>
            <Field label="Search" optional>
              <TextInput icon={Search} type="search" placeholder="Exact invoice number" />
            </Field>
            <Field label="Disabled">
              <TextInput disabled defaultValue="Not editable" />
            </Field>
            <Field label="Group by">
              <Select defaultValue="month">
                <option value="day">Day</option>
                <option value="month">Month</option>
              </Select>
            </Field>
            <Field label="Toolbar search" hint="36px compact size, for table toolbars only.">
              <TextInput compact icon={Search} placeholder="Search" />
            </Field>
            <Field label="Note" optional>
              <Textarea placeholder="Add context for the audit log" />
            </Field>
          </div>
          <Stack gap={3}>
            <Checkbox
              label="Select all"
              checked={checked === all.length}
              indeterminate={checked > 0 && checked < all.length}
              onChange={(e) => setAll(all.map(() => e.target.checked))}
            />
            {all.map((v, i) => (
              <Checkbox key={i} label={`Option ${i + 1}`} checked={v} onChange={(e) => setAll(all.map((x, j) => (j === i ? e.target.checked : x)))} />
            ))}
            <Checkbox label="With a description" description="Secondary text sits under the label." />
            <Checkbox label="Disabled" disabled />
          </Stack>
        </Stack>
      </Card>
    </Section>
  );
}

function BadgeSection() {
  return (
    <Section id="badges" title="Status badges" description="Vocabulary from the blueprint. Warning and danger text use the accessible overrides.">
      <Card>
        <Inline gap={2}>
          <Badge tone="success">Issued</Badge>
          <Badge tone="danger">Cancelled</Badge>
          <Badge tone="warning">Part credited</Badge>
          <Badge tone="success">Paid</Badge>
          <Badge tone="warning">Unpaid</Badge>
          <Badge>PDF ready</Badge>
          <Badge tone="brand">Generating</Badge>
          <Badge tone="danger">PDF failed</Badge>
          <Badge tone="warning">Reserved</Badge>
          <Badge dot={false}>Admin</Badge>
          <Badge dot={false}>Finance</Badge>
        </Inline>
      </Card>
    </Section>
  );
}

function CardSection() {
  return (
    <Section id="cards" title="Cards">
      <Grid cols={3}>
        <Card>
          <p className="type-heading">Simple card</p>
          <p className="type-body">Surface, 28px radius, a ring and an extra-small shadow.</p>
        </Card>
        <Card padded={false}>
          <CardHeader title="Structured card" description="Header, body and footer parts." headingLevel={3} actions={<IconButton icon={Ellipsis} label="Card actions" />} />
          <CardBody>
            <p className="type-body">The footer is the official settings-card band.</p>
          </CardBody>
          <CardFooter>
            <span>Changes apply to every user.</span>
            <Button size="sm">Save changes</Button>
          </CardFooter>
        </Card>
        <Card tone="danger" padded={false}>
          <CardHeader title="Danger zone" description="Irreversible actions live in a ringed card." headingLevel={3} />
          <CardBody>
            <p className="type-body">Each action opens a confirmation first.</p>
          </CardBody>
          <CardFooter>
            <span>This cannot be undone.</span>
            <Button size="sm" variant="danger">
              Delete
            </Button>
          </CardFooter>
        </Card>
      </Grid>
    </Section>
  );
}

function TabsSection() {
  return (
    <Section id="tabs" title="Tabs" description="Left and Right move between tabs; Tab moves into the panel.">
      <Card>
        <Tabs
          label="Example sections"
          items={[
            { id: "one", label: "Overview", content: <p className="type-body">Only the selected tab is in the tab order.</p> },
            { id: "two", label: "Activity", count: 3, content: <p className="type-body">Counts sit beside the label.</p> },
            { id: "three", label: "Settings", content: <p className="type-body">Home and End jump to the first and last tab.</p> },
          ]}
        />
      </Card>
    </Section>
  );
}

function OverlaySection() {
  const { toast } = useToast();
  const [open, setOpen] = useState<null | "info" | "confirm">(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <Section id="overlays" title="Dialogs, menus and toasts" description="Escape closes. Focus returns to the control that opened it.">
      <Card>
        <Inline gap={2}>
          <Button variant="secondary" onClick={() => setOpen("info")}>
            Open dialog
          </Button>
          <Button variant="secondary" onClick={() => setOpen("confirm")}>
            Open confirmation
          </Button>
          <Dropdown
            align="start"
            trigger={(p) => (
              <Button variant="secondary" trailingIcon={Ellipsis} {...p}>
                Actions
              </Button>
            )}
            items={[
              { id: "view", label: "View document", icon: FileText, onSelect: () => toast({ tone: "info", title: "View document selected" }) },
              { id: "download", label: "Download", icon: Download, onSelect: () => toast({ title: "Download selected" }) },
              { id: "disabled", label: "Regenerate", icon: RefreshCw, onSelect: () => undefined, disabled: true },
              { type: "separator", id: "sep" },
              { id: "cancel", label: "Cancel", icon: CircleX, tone: "danger", onSelect: () => setOpen("confirm") },
            ]}
          />
          <Button variant="ghost" onClick={() => toast({ title: "Changes saved" })}>
            Success toast
          </Button>
          <Button variant="ghost" onClick={() => toast({ tone: "warning", title: "Check the details", description: "Warning toasts leave after 7 seconds." })}>
            Warning toast
          </Button>
          <Button variant="ghost" onClick={() => toast({ tone: "danger", title: "Something went wrong", description: "Error toasts stay until dismissed." })}>
            Error toast
          </Button>
        </Inline>
      </Card>

      <Dialog
        open={open === "info"}
        onClose={() => setOpen(null)}
        title="Dialog title"
        description="Dialogs keep focus inside until they close. The page behind is inert."
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(null)}>
              Close
            </Button>
            <Button onClick={() => setOpen(null)}>Continue</Button>
          </>
        }
      >
        <Field label="Example field">
          <TextInput placeholder="Focus moves here with Tab" />
        </Field>
      </Dialog>

      <Dialog
        open={open === "confirm"}
        onClose={() => setOpen(null)}
        title="Confirm an irreversible action"
        description="Destructive confirmations focus Cancel first, so Enter never triggers the action by accident."
        initialFocusRef={cancelRef}
        actions={
          <>
            <Button ref={cancelRef} variant="ghost" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => setOpen(null)}>
              Confirm
            </Button>
          </>
        }
      />
    </Section>
  );
}

function LoadingSection() {
  return (
    <Section id="loading" title="Skeletons" description="Shaped like the content they replace. The shimmer stops with reduced motion.">
      <Grid cols={3}>
        <Card>
          <Stack gap={3}>
            <Skeleton width="40%" height="0.875rem" />
            <Skeleton width="60%" height="1.75rem" radius="md" />
            <SkeletonText lines={2} />
          </Stack>
        </Card>
        <Card>
          <Stack gap={3}>
            <Inline gap={3} nowrap>
              <Skeleton width="2.75rem" height="2.75rem" radius="md" />
              <Stack gap={2} className={styles.measure}>
                <Skeleton width="8rem" height="0.875rem" />
                <Skeleton width="5rem" height="0.75rem" />
              </Stack>
            </Inline>
            <SkeletonText lines={3} />
          </Stack>
        </Card>
        <Card>
          <Stack gap={3}>
            <Skeleton height="2.25rem" radius="control" />
            <Skeleton height="2.25rem" radius="control" />
            <Skeleton width="6rem" height="1.5rem" radius="full" />
          </Stack>
        </Card>
      </Grid>
    </Section>
  );
}

function EmptySection() {
  return (
    <Section id="empty" title="Empty states">
      <Grid cols={2}>
        <EmptyState
          title="Nothing here yet"
          description="The official picture: a fanned stack of app tiles, then one sentence and one action."
          actions={
            <Button size="sm" variant="secondary">
              Learn more
            </Button>
          }
          headingLevel={3}
        />
        <EmptyState
          art={SearchX}
          title="Nothing matches these filters"
          description="Check the spelling, or clear the filters."
          actions={
            <Button size="sm" variant="secondary">
              Clear filters
            </Button>
          }
          headingLevel={3}
        />
      </Grid>
    </Section>
  );
}
