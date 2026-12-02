import type { CSSProperties, ReactNode } from "react";
import { cx } from "../../lib/cx";
import styles from "./Layout.module.css";

/** Steps of the official 4px spacing scale (see app-tokens.css). */
export type Space = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 10 | 12 | 14;

type BlockTag = "div" | "section" | "main" | "header" | "footer" | "nav" | "article" | "aside" | "ul" | "ol" | "li" | "form";

interface BaseProps {
  as?: BlockTag;
  className?: string;
  children?: ReactNode;
  id?: string;
  /** For example "group" when the row is a labelled set of related controls. */
  role?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

const gapVar = (gap: Space | undefined): CSSProperties | undefined =>
  gap === undefined ? undefined : ({ "--gap": `var(--space-${gap})` } as CSSProperties);

/** Centred page-width wrapper with the official responsive inline padding. */
export function Container({ as: Tag = "div", className, children, ...rest }: BaseProps) {
  return (
    <Tag className={cx(styles.container, className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Vertical flow with a consistent gap. */
export function Stack({ as: Tag = "div", gap, className, children, ...rest }: BaseProps & { gap?: Space }) {
  return (
    <Tag className={cx(styles.stack, className)} style={gapVar(gap)} {...rest}>
      {children}
    </Tag>
  );
}

interface InlineProps extends BaseProps {
  gap?: Space;
  align?: "start" | "center" | "end" | "baseline" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  /** Keep items on one line instead of wrapping. */
  nowrap?: boolean;
  /** Stack full width below 640px (official phone rule for button rows). */
  collapse?: boolean;
}

const flexValue = { start: "flex-start", center: "center", end: "flex-end", baseline: "baseline", stretch: "stretch", between: "space-between" } as const;

/** Horizontal row that wraps, for toolbars, button groups and meta lines. */
export function Inline({ as: Tag = "div", gap, align, justify, nowrap, collapse, className, children, ...rest }: InlineProps) {
  const style = {
    ...gapVar(gap),
    ...(align && { "--align": flexValue[align] }),
    ...(justify && { "--justify": flexValue[justify] }),
  } as CSSProperties;
  return (
    <Tag className={cx(styles.inline, nowrap && styles.nowrap, collapse && styles.collapse, className)} style={style} {...rest}>
      {children}
    </Tag>
  );
}

/** Official card grid: one column, two from 640px, `cols` from 1100px. */
export function Grid({ as: Tag = "div", cols = 3, gap, className, children, ...rest }: BaseProps & { cols?: 2 | 3 | 4; gap?: Space }) {
  const style = { ...gapVar(gap), "--cols": cols } as CSSProperties;
  return (
    <Tag className={cx(styles.grid, className)} style={style} {...rest}>
      {children}
    </Tag>
  );
}

/** First focusable element on every page (official accessibility rule). */
export function SkipLink({ href = "#main", children = "Skip to content" }: { href?: string; children?: ReactNode }) {
  return (
    <a className={styles.skipLink} href={href}>
      {children}
    </a>
  );
}

/** Text for assistive technology only. */
export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
