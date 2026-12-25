import { useEffect, useRef, useState, type CSSProperties, type FC, type ReactElement } from "react";
import type { PDFDocumentProxy, RenderTask, TextLayer } from "pdfjs-dist";
import type { PdfLinkAnnotation } from "../../domain/export/pdfLayoutTypes";
import type { CookbookPdf } from "./useCookbookPdf";
import styles from "./CookbookBuilderModal.module.css";

interface PdfPageProps {
  document: PDFDocumentProxy;
  number: number;
  scale: number;
  width: number;
  height: number;
  links: PdfLinkAnnotation[];
  onJump: (page: number, targetY?: number) => void;
}

const PdfPage: FC<PdfPageProps> = ({ document, number, scale, width, height, links, onJump }): ReactElement => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"drawing" | "ready" | "error">("drawing");

  useEffect((): (() => void) => {
    const canvas = canvasRef.current!;
    const container = textRef.current!;
    let active = true;
    let renderTask: RenderTask | undefined;
    let layer: TextLayer | undefined;
    const draw = async (): Promise<void> => {
      try {
        const [{ TextLayer: PdfTextLayer }, { renderCookbookPage }, page] = await Promise.all([
          import("pdfjs-dist/legacy/build/pdf.mjs"), import("./pdfReader"), document.getPage(number)
        ]);
        if (!active) return;
        renderTask = renderCookbookPage(page, canvas, scale, Math.min(3, window.devicePixelRatio * 1.35));
        await renderTask.promise;
        if (!active) return;
        setStatus("ready");
        layer = new PdfTextLayer({
          textContentSource: page.streamTextContent(),
          viewport: page.getViewport({ scale }),
          container
        });
        await layer.render();
      } catch {
        if (active && !layer) setStatus("error");
      }
    };
    void draw();
    return (): void => {
      active = false;
      renderTask?.cancel();
      layer?.cancel();
    };
  }, [document, number, scale]);

  return (
    <div
      className={styles.pdfPage}
      data-testid={"pdf-preview-page-" + number}
      data-status={status}
      style={{ width: width * scale, height: height * scale, "--scale-factor": scale } as CSSProperties}
      aria-label={"PDF page " + number}
    >
      <canvas ref={canvasRef} className={styles.pdfCanvas} aria-hidden="true" />
      <div ref={textRef} className={styles.pdfText} />
      {status === "error" && <p className={styles.pageError} role="alert">This page could not be displayed.</p>}
      {status === "ready" && links.map((link, index: number): ReactElement => (
        <a
          key={index}
          data-testid="print_studio.pdf_link"
          className={styles.pdfLink}
          aria-label={link.label}
          title={link.label}
          href={"#pdf-page-" + link.targetPage}
          style={{
            left: link.x * scale,
            top: (height - link.y - link.height) * scale,
            width: link.width * scale,
            height: link.height * scale
          }}
          onClick={(event): void => {
            event.preventDefault();
            onJump(link.targetPage, link.targetY);
          }}
        />
      ))}
    </div>
  );
};

type Zoom = "width" | "page" | "1" | "1.5" | "2";

export const CookbookPdfPreview: FC<{ pdf: CookbookPdf } > = ({ pdf }): ReactElement => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [position, setPosition] = useState<{ page: number; targetY?: number }>({ page: 1 });
  const [zoom, setZoom] = useState<Zoom>("width");
  const { pageWidth, pageHeight, pages } = pdf.layout;
  const page = Math.min(position.page, pages.length);

  useEffect((): (() => void) => {
    const viewport = viewportRef.current!;
    const observe = (): void => {
      setDimensions({ width: viewport.clientWidth, height: viewport.clientHeight });
    };
    const observer = new ResizeObserver(observe);
    observer.observe(viewport);
    observe();
    return (): void => observer.disconnect();
  }, []);

  const gutter = dimensions.width < 550 ? 24 : 48;
  const fitWidth = Math.min(1.2, Math.max(0.2, (dimensions.width - gutter) / pageWidth));
  const scale = zoom === "width" ? fitWidth : zoom === "page"
    ? Math.min(fitWidth, Math.max(0.2, (dimensions.height - gutter) / pageHeight))
    : Number(zoom);
  const jump = (pageNumber: number, targetY?: number): void => setPosition({ page: pageNumber, targetY });

  useEffect((): void => {
    viewportRef.current?.scrollTo({
      top: position.targetY === undefined ? 0 : Math.max(0, (pageHeight - position.targetY) * scale),
      left: 0
    });
  }, [position, scale, pageHeight]);

  return (
    <>
      <div className={styles.viewerToolbar} aria-label="PDF page controls">
        <div className={styles.pagination}>
          <button type="button" data-testid="print_studio.previous_page" aria-label="Previous page" onClick={(): void => jump(page - 1)} disabled={page === 1}>‹</button>
          <select data-testid="print_studio.page_select" aria-label="PDF page" value={page} onChange={(event): void => jump(Number(event.target.value))}>
            {pages.map(({ pageNumber }): ReactElement => <option key={pageNumber} value={pageNumber}>{pageNumber}</option>)}
          </select>
          <span>of {pages.length}</span>
          <button type="button" data-testid="print_studio.next_page" aria-label="Next page" onClick={(): void => jump(page + 1)} disabled={page === pages.length}>›</button>
        </div>
        <select data-testid="print_studio.zoom_select" aria-label="PDF zoom" value={zoom} onChange={(event): void => setZoom(event.target.value as Zoom)}>
          <option value="width">Fit width</option>
          <option value="page">Fit page</option>
          <option value="1">100%</option>
          <option value="1.5">150%</option>
          <option value="2">200%</option>
        </select>
      </div>
      {pdf.missingPhotos > 0 && (
        <p className={styles.previewNotice} role="status">
          {pdf.missingPhotos === 1 ? "One recipe photo could not be loaded." : pdf.missingPhotos + " recipe photos could not be loaded."}
        </p>
      )}
      <div className={styles.pdfViewport} ref={viewportRef} data-testid="print-preview-paper" data-format="pdf">
        {dimensions.width > 0 && (
          <PdfPage
            key={page + "/" + scale}
            document={pdf.document}
            number={page}
            scale={scale}
            width={pageWidth}
            height={pageHeight}
            links={pages[page - 1].links}
            onJump={jump}
          />
        )}
      </div>
    </>
  );
};
