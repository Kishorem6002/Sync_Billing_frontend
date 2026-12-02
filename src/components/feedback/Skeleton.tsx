import type { CSSProperties } from "react";
import { cx } from "../../lib/cx";
import styles from "./Skeleton.module.css";

type Radius = "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | "control" | "full";

export interface SkeletonProps {
  /** CSS length, default 100%. */
  width?: string;
  /** CSS length, default 1rem. */
  height?: string;
  /** Match the radius of the content it stands in for. */
  radius?: Radius;
  className?: string;
}

/**
 * Placeholder in the shape of content that is loading. Hidden from assistive technology: the
 * container that is loading should carry aria-busy="true" and a visually hidden "Loading" label.
 */
export function Skeleton({ width, height, radius = "sm", className }: SkeletonProps) {
  const style = {
    ...(width && { "--w": width }),
    ...(height && { "--h": height }),
    "--r": `var(--radius-${radius})`,
  } as CSSProperties;
  return <span aria-hidden="true" className={cx(styles.skel, "motion-shimmer", className)} style={style} />;
}

/** Lines of body text; the last line is shorter so it reads as a paragraph. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cx(styles.lines, className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height="0.75rem" />
      ))}
    </span>
  );
}
