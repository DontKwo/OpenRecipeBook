import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type ReactElement
} from "react";
import type { Recipe, DictionaryIngredient } from "../../domain/recipe/types";
import { PREVIEW_FALLBACK_INK, rgbChannelCss } from "../../styles/palette";
import { resolvePhotoUrl } from "../../domain/recipe/photoPipeline";
import {
  generateCookbookHtml,
  generateCookbookMarkdown,
  generateCookbookText,
  type CookbookOptions
} from "../../domain/export/cookbookGenerator";
import {
  buildCookbookDocumentLayout,
  PDF_PAGE_HEIGHT,
  PDF_PAGE_WIDTH,
  type EmbeddedPdfImage,
  type LayoutPageData,
  type OutputFormat,
  type PdfDrawOp,
  type PdfFontKey
} from "../../domain/export/pdfLayout";

export interface CookbookPreviewPaneProps {
  recipes: Recipe[];
  options: CookbookOptions;
  outputFormat: OutputFormat;
  userIngredients: DictionaryIngredient[];
}

function rgbCss(rgb: string): string {
  const parts = rgb.trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return PREVIEW_FALLBACK_INK;
  return rgbChannelCss(parts[0], parts[1], parts[2]);
}

function fontCss(font: PdfFontKey): { fontFamily: string; fontWeight: number; fontStyle: string } {
  if (font === "F2") return { fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, fontStyle: "normal" };
  if (font === "F3") return { fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 400, fontStyle: "italic" };
  if (font === "F4") return { fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 700, fontStyle: "normal" };
  if (font === "F5") return { fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 400, fontStyle: "normal" };
  return { fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 400, fontStyle: "normal" };
}

function renderPdfOpElement(
  op: PdfDrawOp,
  idx: number,
  recipesById: Map<string, Recipe>
): ReactElement | null {
  if (op.kind === "rect") {
    const top = PDF_PAGE_HEIGHT - op.y - op.height;
    return (
      <div
        key={idx}
        style={{
          position: "absolute",
          left: op.x,
          top,
          width: op.width,
          height: op.height,
          backgroundColor: op.fillRgb ? rgbCss(op.fillRgb) : "transparent",
          border: op.strokeRgb ? `${Math.max(1, op.lineWidth || 1)}px solid ${rgbCss(op.strokeRgb)}` : "none",
          boxSizing: "border-box",
          pointerEvents: "none"
        }}
      />
    );
  }

  if (op.kind === "line") {
    const isHorizontal = Math.abs(op.y1 - op.y2) < 0.5;
    const left = Math.min(op.x1, op.x2);
    const top = PDF_PAGE_HEIGHT - Math.max(op.y1, op.y2);
    const width = isHorizontal ? Math.abs(op.x2 - op.x1) : Math.max(1, op.lineWidth);
    const height = isHorizontal ? Math.max(1, op.lineWidth) : Math.abs(op.y2 - op.y1);
    return (
      <div
        key={idx}
        style={{
          position: "absolute",
          left,
          top,
          width,
          height,
          backgroundColor: rgbCss(op.strokeRgb),
          pointerEvents: "none"
        }}
      />
    );
  }

  if (op.kind === "text") {
    const style = fontCss(op.font);
    const top = PDF_PAGE_HEIGHT - op.y - op.size * 0.92;
    return (
      <div
        key={idx}
        style={{
          position: "absolute",
          left: op.align === "right" ? undefined : op.x,
          right: op.align === "right" ? PDF_PAGE_WIDTH - op.x : undefined,
          transform: op.align === "center" ? "translateX(-50%)" : undefined,
          top,
          fontFamily: style.fontFamily,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          fontSize: `${op.size}px`,
          lineHeight: 1.15,
          color: rgbCss(op.rgb),
          whiteSpace: "nowrap",
          pointerEvents: "none"
        }}
      >
        {op.text}
      </div>
    );
  }

  if (op.kind === "stars") {
    const top = PDF_PAGE_HEIGHT - op.y - op.size;
    const count = Math.min(5, Math.max(0, Math.round(op.rating)));
    return (
      <div
        key={idx}
        style={{
          position: "absolute",
          left: op.x,
          top,
          display: "inline-flex",
          gap: "var(--px-2)",
          pointerEvents: "none"
        }}
      >
        {[0, 1, 2, 3, 4].map((starIdx) => (
          <svg
            key={starIdx}
            width={op.size}
            height={op.size}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <polygon
              points="12,2 15.1,8.5 22,9.3 17,14.1 18.3,21 12,17.6 5.7,21 7,14.1 2,9.3 8.9,8.5"
              fill={starIdx < count ? "var(--hex-d68a1f)" : "none"}
              stroke={starIdx < count ? "var(--hex-d68a1f)" : "var(--hex-cfd4cf)"} strokeWidth="1.6" />
          </svg>
        ))}
      </div>
    );
  }

  if (op.kind === "image") {
    const rec = recipesById.get(op.recipeId);
    const src = resolvePhotoUrl(rec?.photoIds?.[0]);
    if (!src) return null;
    const top = PDF_PAGE_HEIGHT - op.y - op.height;
    return (
      <img
        key={idx}
        src={src}
        alt={rec?.title || "Recipe photo"}
        referrerPolicy="no-referrer"
        style={{
          position: "absolute",
          left: op.x,
          top,
          width: op.width,
          height: op.height,
          objectFit: "cover",
          borderRadius: "var(--px-3)",
          pointerEvents: "none"
        }}
      />
    );
  }

  return null;
}

export const CookbookPreviewPane: FC<CookbookPreviewPaneProps> = ({
  recipes,
  options,
  outputFormat,
  userIngredients
}): ReactElement => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== "undefined" ? Math.min(640, Math.max(260, window.innerWidth - 36)) : 640
  );
  const [iframeHeight, setIframeHeight] = useState<number>(920);
  const [imageDims, setImageDims] = useState<Record<string, { width: number; height: number }>>({});

  useEffect((): void => {
    if (!options.includePhotos || typeof Image === "undefined") return;
    for (const rec of recipes) {
      const url = resolvePhotoUrl(rec.photoIds?.[0]);
      if (!url || imageDims[rec.id]) continue;
      const img = new Image();
      if (/^https?:\/\//i.test(url)) {
        img.referrerPolicy = "no-referrer";
      }
      img.onload = (): void => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          setImageDims((prev) => (prev[rec.id] ? prev : { ...prev, [rec.id]: { width: img.naturalWidth, height: img.naturalHeight } }));
        }
      };
      img.src = url;
    }
  }, [recipes, options.includePhotos, imageDims]);

  useEffect((): (() => void) | void => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = (): void => {
      const next = Math.max(260, el.clientWidth - 4);
      setContainerWidth(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return (): void => ro.disconnect();
  }, []);

  const recipesById = useMemo(
    () => new Map<string, Recipe>(recipes.map((r) => [r.id, r])),
    [recipes]
  );

  const previewImageSlots = useMemo((): Record<string, EmbeddedPdfImage> => {
    const out: Record<string, EmbeddedPdfImage> = {};
    if (!options.includePhotos) return out;
    for (const r of recipes) {
      const url = resolvePhotoUrl(r.photoIds?.[0]);
      if (url) {
        const dims = imageDims[r.id] || { width: 800, height: 500 };
        out[r.id] = { recipeId: r.id, jpegBytes: new Uint8Array(0), width: dims.width, height: dims.height, previewSrc: url };
      }
    }
    return out;
  }, [recipes, options.includePhotos, imageDims]);

  const pdfLayout = useMemo(
    () => buildCookbookDocumentLayout(recipes, options, userIngredients, previewImageSlots),
    [recipes, options, userIngredients, previewImageSlots]
  );

  const htmlPreviewDoc = useMemo(
    () => (outputFormat === "html" || outputFormat === "print"
      ? generateCookbookHtml(recipes, options, userIngredients, outputFormat === "html")
      : ""),
    [outputFormat, recipes, options, userIngredients]
  );

  const markdownPreview = useMemo(
    () => (outputFormat === "md" ? generateCookbookMarkdown(recipes, options, userIngredients) : ""),
    [outputFormat, recipes, options, userIngredients]
  );

  const textPreview = useMemo(
    () => (outputFormat === "txt" ? generateCookbookText(recipes, options, userIngredients) : ""),
    [outputFormat, recipes, options, userIngredients]
  );

  const jumpToPage = (pageNum: number): void => {
    const target = pageRefs.current[pageNum];
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (recipes.length === 0) {
    return (
      <div
        ref={wrapRef}
        data-testid="print-preview-paper"
        data-columns={options.twoColumnLayout ? "2" : "1"}
        style={{
          width: "100%",
          maxWidth: 680,
          background: "var(--hex-ffffff)",
          color: "var(--hex-444444)",
          padding: "var(--px-36) var(--px-16)",
          borderRadius: 4,
          textAlign: "center",
          border: "var(--px-1) solid var(--black-a01)"
        }}
      >
        <h3 style={{ margin: "0 0 var(--px-8) 0" }}>No Recipes Selected</h3>
        <p style={{ margin: 0, fontSize: "0.875rem" }}>
          Select at least one recipe in Options to preview, print, or export.
        </p>
      </div>
    );
  }

  if (outputFormat === "md" || outputFormat === "txt") {
    const rawContent = outputFormat === "md" ? markdownPreview : textPreview;
    return (
      <div
        ref={wrapRef}
        data-testid="print-preview-paper"
        data-columns={options.twoColumnLayout ? "2" : "1"}
        data-format={outputFormat}
        style={{
          width: "100%",
          maxWidth: 740,
          background: "var(--hex-ffffff)",
          color: "var(--hex-1a1f1c)",
          padding: "var(--px-20)",
          borderRadius: 4,
          border: "var(--px-1) solid var(--black-a012)",
          boxShadow: "0 var(--px-6) var(--px-24) var(--black-a01)",
          boxSizing: "border-box"
        }}
      >
        <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--hex-666666)", textTransform: "uppercase", marginBottom: 10 }}>
          Exact {outputFormat === "md" ? "Markdown (.md)" : "Plain Text (.txt)"} Output Preview
        </div>
        <pre
          style={{
            margin: 0,
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
            fontSize: "0.8rem",
            lineHeight: 1.5
          }}
        >
          {rawContent}
        </pre>
      </div>
    );
  }

  if (outputFormat === "html" || outputFormat === "print") {
    const designWidth = 740;
    const scale = Math.min(1, containerWidth / designWidth);
    const scaledWidth = Math.round(designWidth * scale);
    const scaledHeight = Math.round(iframeHeight * scale);
    return (
      <div
        ref={wrapRef}
        data-testid="print-preview-paper"
        data-columns={options.twoColumnLayout ? "2" : "1"}
        data-format={outputFormat}
        style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}
      >
        <div style={{ fontSize: "0.75rem", color: "var(--muted)", fontWeight: 600 }}>
          Exact {outputFormat === "print" ? "Print Sheet" : "HTML"} Preview ({options.twoColumnLayout ? "2-Column" : "1-Column"})
        </div>
        <div
          style={{
            width: scaledWidth,
            height: scaledHeight,
            overflow: "hidden",
            background: "var(--hex-ffffff)",
            borderRadius: 4,
            boxShadow: "0 var(--px-6) var(--px-24) var(--black-a012)",
            border: "var(--px-1) solid var(--black-a012)"
          }}
        >
          <iframe
            title={`Cookbook ${outputFormat} preview`}
            srcDoc={htmlPreviewDoc}
            onLoad={(e): void => {
              try {
                const h = e.currentTarget.contentDocument?.documentElement?.scrollHeight;
                if (h && h > 200) setIframeHeight(h + 24);
              } catch {
                // Keep default frame height when sandboxed
              }
            }}
            style={{
              width: designWidth,
              height: iframeHeight,
              border: "none",
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              background: "var(--hex-ffffff)"
            }}
          />
        </div>
      </div>
    );
  }

  const pdfScale = Math.min(1.06, containerWidth / PDF_PAGE_WIDTH);
  const scaledPageW = Math.round(PDF_PAGE_WIDTH * pdfScale);
  const scaledPageH = Math.round(PDF_PAGE_HEIGHT * pdfScale);

  return (
    <div
      ref={wrapRef}
      data-testid="print-preview-paper"
      data-columns={options.twoColumnLayout ? "2" : "1"}
      data-format="pdf"
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 14
      }}
    >
      <div style={{ fontSize: "0.75rem", color: "var(--muted)", fontWeight: 600 }}>
        Exact PDF Preview &bull; {pdfLayout.pages.length} Page{pdfLayout.pages.length === 1 ? "" : "s"} &bull; {options.twoColumnLayout ? "2-Column" : "1-Column"}
      </div>

      {pdfLayout.pages.map((page: LayoutPageData): ReactElement => (
        <div
          key={page.pageNumber}
          ref={(el): void => {
            pageRefs.current[page.pageNumber] = el;
          }}
          data-testid={`pdf-preview-page-${page.pageNumber}`}
          style={{
            width: scaledPageW,
            height: scaledPageH,
            position: "relative",
            overflow: "hidden",
            background: "var(--hex-ffffff)",
            borderRadius: 4,
            border: "var(--px-1) solid var(--black-a014)",
            boxShadow: "0 var(--px-8) var(--px-26) var(--black-a013)",
            flexShrink: 0
          }}
        >
          <div
            style={{
              width: PDF_PAGE_WIDTH,
              height: PDF_PAGE_HEIGHT,
              position: "relative",
              background: "var(--hex-ffffff)",
              transform: `scale(${pdfScale})`,
              transformOrigin: "top left",
              userSelect: "text"
            }}
          >
            {page.ops.map((op, opIdx) => renderPdfOpElement(op, opIdx, recipesById))}

            {page.links.map((lnk, lIdx) => (
              <button
                key={`lnk-${lIdx}`}
                type="button"
                data-testid="print_studio.preview_link"
                title={`${lnk.label} (Go to page ${lnk.targetPage})`}
                onClick={(): void => jumpToPage(lnk.targetPage)}
                style={{
                  position: "absolute",
                  left: lnk.x,
                  top: PDF_PAGE_HEIGHT - lnk.y - lnk.height,
                  width: lnk.width,
                  height: lnk.height,
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 0
                }}
                aria-label={`${lnk.label} (Page ${lnk.targetPage})`}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
