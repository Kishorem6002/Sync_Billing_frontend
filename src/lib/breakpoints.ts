/**
 * Breakpoints used by the official live reference (docs/EFIQ_DESIGN_SYSTEM_AUDIT.md section 6.1).
 * CSS modules repeat these as literal px values because custom properties cannot be used in
 * media queries. Keep both in step.
 */
export const BREAKPOINTS = {
  /** Container padding steps up, grids go to two columns, phones end. */
  sm: 640,
  /** Settings rows go two-column. */
  md: 760,
  /** App shell shows the sidebar. */
  lg: 900,
  /** Root font scales to 90%; container padding 32px. */
  xl: 1024,
  /** Grids reach three or four columns. */
  "2xl": 1100,
} as const;

export type Breakpoint = keyof typeof BREAKPOINTS;

export const minWidth = (bp: Breakpoint) => `(min-width: ${BREAKPOINTS[bp]}px)`;
