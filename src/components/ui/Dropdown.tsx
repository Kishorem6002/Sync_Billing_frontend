import { Check, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { cx } from "../../lib/cx";
import styles from "./Dropdown.module.css";

export type DropdownItem =
  | {
      type?: "item";
      id: string;
      label: string;
      icon?: LucideIcon;
      onSelect: () => void;
      /** Destructive action. Still needs its own confirmation dialog. */
      tone?: "default" | "danger";
      disabled?: boolean;
      /** Makes the item a radio choice (menuitemradio) and marks the current one with a tick. */
      checked?: boolean;
    }
  | { type: "separator"; id: string };

/** Props to spread on the trigger element (a Button or IconButton). */
export interface DropdownTriggerProps {
  ref: Ref<HTMLButtonElement>;
  id: string;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  "aria-controls": string | undefined;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}

export interface DropdownProps {
  /** Renders the trigger. Spread the props onto a Button or IconButton. */
  trigger: (props: DropdownTriggerProps) => ReactNode;
  items: DropdownItem[];
  /** Which edge of the trigger the menu lines up with. */
  align?: "start" | "end";
  /** Non-interactive content above the items (for example who is signed in). Kept outside role="menu". */
  header?: ReactNode;
  className?: string;
}

type Item = Extract<DropdownItem, { onSelect: () => void }>;
const isItem = (i: DropdownItem): i is Item => i.type !== "separator";

/**
 * WAI-ARIA menu button. Enter, Space or Down opens on the first item; Up opens on the last.
 * In the menu: Up and Down move, Home and End jump, a letter jumps to the next item starting with
 * it, Enter or Space runs the item, Escape closes and returns focus, Tab closes.
 */
export function Dropdown({ trigger, items, align = "start", header, className }: DropdownProps) {
  const baseId = useId();
  const triggerId = `${baseId}-trigger`;
  const menuId = `${baseId}-menu`;
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const actionable = items.filter(isItem);
  const enabledIndexes = actionable.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openAt = (where: "first" | "last") => {
    if (enabledIndexes.length === 0) return;
    setFocusIndex(where === "first" ? enabledIndexes[0]! : enabledIndexes[enabledIndexes.length - 1]!);
    setOpen(true);
  };

  // Flip above the trigger when the menu would run off the bottom of the viewport.
  useLayoutEffect(() => {
    if (!open || !menuRef.current || !triggerRef.current) return;
    const t = triggerRef.current.getBoundingClientRect();
    const h = panelRef.current?.offsetHeight ?? menuRef.current.offsetHeight;
    setUp(t.bottom + h + 16 > window.innerHeight && t.top > h + 16);
  }, [open]);

  useEffect(() => {
    if (open) itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, close]);

  const move = (delta: 1 | -1) => {
    const pos = enabledIndexes.indexOf(focusIndex);
    const next = enabledIndexes[(pos + delta + enabledIndexes.length) % enabledIndexes.length];
    if (next !== undefined) setFocusIndex(next);
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        break;
      case "Home":
        e.preventDefault();
        setFocusIndex(enabledIndexes[0]!);
        break;
      case "End":
        e.preventDefault();
        setFocusIndex(enabledIndexes[enabledIndexes.length - 1]!);
        break;
      case "Escape":
        e.preventDefault();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const ch = e.key.toLowerCase();
          const order = [...enabledIndexes.filter((i) => i > focusIndex), ...enabledIndexes.filter((i) => i <= focusIndex)];
          const hit = order.find((i) => actionable[i]!.label.toLowerCase().startsWith(ch));
          if (hit !== undefined) setFocusIndex(hit);
        }
    }
  };

  const run = (item: Item) => {
    if (item.disabled) return;
    close(true);
    item.onSelect();
  };

  const triggerProps: DropdownTriggerProps = {
    ref: triggerRef,
    id: triggerId,
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": open ? menuId : undefined,
    onClick: () => (open ? close(false) : openAt("first")),
    // Enter and Space reach onClick natively; only the arrow keys need handling here.
    onKeyDown: (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        openAt("first");
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        openAt("last");
      }
    },
  };

  // Position of each actionable item among actionable items (separators excluded).
  const actionIndexById = new Map(actionable.map((it, i) => [it.id, i]));

  return (
    <div ref={rootRef} className={cx(styles.root, className)}>
      {trigger(triggerProps)}
      {open && (
        <div ref={panelRef} className={cx(styles.panel, styles[align], up && styles.up, "motion-menu-in")}>
          {header && <div className={styles.header}>{header}</div>}
          <div ref={menuRef} id={menuId} role="menu" aria-labelledby={triggerId} className={styles.menu} onKeyDown={onMenuKeyDown}>
          {items.map((item) => {
            if (!isItem(item)) return <div key={item.id} role="separator" className={styles.separator} />;
            const index = actionIndexById.get(item.id)!;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role={item.checked === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={item.checked}
                tabIndex={-1}
                aria-disabled={item.disabled || undefined}
                className={cx(styles.item, item.tone === "danger" && styles.danger)}
                onClick={() => run(item)}
                onPointerMove={() => !item.disabled && index !== focusIndex && setFocusIndex(index)}
              >
                {Icon && <Icon aria-hidden="true" strokeWidth={2} />}
                {item.label}
                {item.checked && <Check aria-hidden="true" strokeWidth={2} className={styles.check} />}
              </button>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}
