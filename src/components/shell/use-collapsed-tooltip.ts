import { useCallback, useEffect, useState, type FocusEvent, type MouseEvent } from "react";

export interface CollapsedTooltipState {
  label: string;
  top: number;
  left: number;
}

/**
 * Tracks a hover/keyboard-focus tooltip anchored to the right edge of collapsed sidebar controls
 * so tooltips render outside scroll containers without clipping.
 */
export function useCollapsedTooltip(enabled: boolean) {
  const [tip, setTip] = useState<CollapsedTooltipState | null>(null);

  const hide = useCallback(() => setTip(null), []);

  const show = useCallback(
    (el: HTMLElement, label: string) => {
      if (!enabled) return;
      const rect = el.getBoundingClientRect();
      setTip({
        label,
        top: rect.top + rect.height / 2,
        left: rect.right + 10,
      });
    },
    [enabled],
  );

  useEffect(() => {
    if (!enabled) return;
    const dismiss = () => setTip(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("scroll", dismiss, { capture: true, passive: true });
    window.addEventListener("resize", dismiss, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled]);

  const bindTooltip = useCallback(
    (label: string) => ({
      onMouseEnter: (e: MouseEvent<HTMLElement>) => show(e.currentTarget, label),
      onMouseLeave: hide,
      onFocus: (e: FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget, label);
      },
      onBlur: hide,
      onPointerDown: hide,
    }),
    [hide, show],
  );

  return { tip: enabled ? tip : null, bindTooltip, hideTooltip: hide };
}
