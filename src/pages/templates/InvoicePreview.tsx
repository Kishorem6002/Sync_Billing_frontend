import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cx } from "../../lib/cx";
import css from "./templates.module.css";

/** A4 at 96 dpi, the size Chrome lays the invoice out at before printing. */
const A4_W = 794;
const A4_H = 1123;
const MM = 96 / 25.4;
/** Printable height per page: 297mm minus the renderer's 14mm top and bottom margins. */
const PAGE_CONTENT_MM = 297 - 28;

import type { Zoom } from "./preview-data";

/**
 * The invoice exactly as the PDF template lays it out, scaled to fit. The HTML is shown in a
 * sandboxed frame with scripts disabled (the template has none); same-origin is allowed only so
 * the frame's height can be measured for scaling and page guides.
 */
export function InvoicePreview({
  html,
  zoom,
  label,
  thumbnail = false,
  pageGuides = false,
  updating = false,
  selectedSection = null,
  onSelectSection,
}: {
  html: string | null;
  zoom: Zoom;
  label: string;
  /** First page only, not focusable, no pointer events. */
  thumbnail?: boolean;
  pageGuides?: boolean;
  updating?: boolean;
  selectedSection?: string | null;
  onSelectSection?: (section: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const onSelectRef = useRef(onSelectSection);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [contentH, setContentH] = useState(A4_H);

  useEffect(() => {
    onSelectRef.current = onSelectSection;
  }, [onSelectSection]);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const syncFrameExtras = () => {
    const doc = frameRef.current?.contentDocument;
    if (!doc?.documentElement) return;
    setContentH(Math.max(A4_H, doc.documentElement.scrollHeight));
    if (!onSelectRef.current || thumbnail) return;
    if (!doc.getElementById("sb-canvas-editor-style")) {
      const style = doc.createElement("style");
      style.id = "sb-canvas-editor-style";
      style.textContent = `
        header.top, [data-section] { cursor: pointer; transition: outline-color 120ms ease; }
        header.top:hover, [data-section]:hover { outline: 2px dashed #4338ea; outline-offset: 3px; }
        [data-sb-selected="true"] { outline: 2px solid #4338ea !important; outline-offset: 3px; }
      `;
      doc.head?.appendChild(style);
    }
    doc.querySelectorAll("[data-sb-selected]").forEach((el) => el.removeAttribute("data-sb-selected"));
    if (selectedSection) {
      const sel = selectedSection === "header" ? "header.top" : `[data-section="${selectedSection}"]`;
      doc.querySelector(sel)?.setAttribute("data-sb-selected", "true");
    }
    if (!(doc as Document & { __sbBound?: boolean }).__sbBound) {
      (doc as Document & { __sbBound?: boolean }).__sbBound = true;
      doc.addEventListener("click", (e) => {
        const target = e.target as HTMLElement | null;
        const sec = target?.closest("[data-section]")?.getAttribute("data-section") ?? (target?.closest("header.top") ? "header" : null);
        if (sec) onSelectRef.current?.(sec);
      });
    }
  };

  useEffect(() => {
    syncFrameExtras();
  });

  const measure = () => syncFrameExtras();

  const fitW = box.w > 0 ? box.w / A4_W : 0.5;
  const scale = typeof zoom === "number" ? zoom : zoom === "fit-page" && box.h > 0 ? Math.min(fitW, box.h / A4_H) : fitW;
  const shownH = thumbnail ? A4_H : contentH;

  const guides: number[] = [];
  if (pageGuides) {
    for (let k = 1; (14 + k * PAGE_CONTENT_MM) * MM < contentH - 40; k++) guides.push((14 + k * PAGE_CONTENT_MM) * MM);
  }

  return (
    <div ref={boxRef} className={cx(css.previewBox, thumbnail && css.previewThumb)}>
      <div className={css.sheet} style={{ width: A4_W * scale, height: shownH * scale }} aria-busy={updating || !html}>
        {html ? (
          <iframe
            ref={frameRef}
            title={label}
            sandbox="allow-same-origin"
            srcDoc={html}
            onLoad={measure}
            tabIndex={thumbnail ? -1 : 0}
            aria-hidden={thumbnail || undefined}
            className={css.frame}
            style={{ width: A4_W, height: contentH, transform: `scale(${scale})` }}
          />
        ) : (
          <div className={css.sheetLoading}>Preparing preview…</div>
        )}
        {guides.map((y, i) => (
          <div key={y} className={css.pageGuide} style={{ top: y * scale }} aria-hidden="true">
            <span>Page {i + 2} (approx.)</span>
          </div>
        ))}
        {updating && html && <div className={css.updating} aria-hidden="true" />}
      </div>
    </div>
  );
}

/** Zoom toolbar used by the full preview and the editor. */
export function ZoomControls({ zoom, onChange }: { zoom: Zoom; onChange: (z: Zoom) => void }) {
  const steps = [0.5, 0.67, 0.8, 1, 1.25, 1.5];
  const current = typeof zoom === "number" ? zoom : null;
  const step = (dir: 1 | -1) => {
    const base = current ?? 0.8;
    const next = dir > 0 ? steps.find((s) => s > base + 0.001) : [...steps].reverse().find((s) => s < base - 0.001);
    onChange(next ?? base);
  };
  return (
    <div className={css.zoom} role="group" aria-label="Zoom">
      <button type="button" className={cx(css.zoomBtn, zoom === "fit-width" && css.zoomOn)} aria-pressed={zoom === "fit-width"} onClick={() => onChange("fit-width")}>
        Fit width
      </button>
      <button type="button" className={cx(css.zoomBtn, zoom === "fit-page" && css.zoomOn)} aria-pressed={zoom === "fit-page"} onClick={() => onChange("fit-page")}>
        Fit page
      </button>
      <button type="button" className={css.zoomBtn} aria-label="Zoom out" onClick={() => step(-1)}>
        −
      </button>
      <span className={css.zoomValue} aria-live="polite">
        {current ? `${Math.round(current * 100)}%` : "Auto"}
      </span>
      <button type="button" className={css.zoomBtn} aria-label="Zoom in" onClick={() => step(1)}>
        +
      </button>
    </div>
  );
}
