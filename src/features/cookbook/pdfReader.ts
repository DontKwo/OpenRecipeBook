import { GlobalWorkerOptions, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "./pdf.worker?worker&url";
import { escapeHtml, printHtmlDocument, type PrintDocumentResult } from "../../domain/export/cookbookGenerator";

GlobalWorkerOptions.workerSrc = workerUrl;

export function openCookbookPdf(bytes: Uint8Array): PDFDocumentLoadingTask {
  return getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: false
  });
}

export function renderCookbookPage(page: PDFPageProxy, canvas: HTMLCanvasElement, scale: number, pixelRatio: number): ReturnType<PDFPageProxy["render"]> {
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width * pixelRatio);
  canvas.height = Math.ceil(viewport.height * pixelRatio);
  const canvasContext = canvas.getContext("2d", { alpha: false });
  if (!canvasContext) throw new Error("Unable to draw the PDF page");
  return page.render({ canvasContext, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] });
}

export async function printCookbookPdf(title: string, pdf: PDFDocumentProxy): Promise<PrintDocumentResult> {
  const canvas = document.createElement("canvas");
  const pages: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    await renderCookbookPage(page, canvas, 1, 3).promise;
    pages.push('<img alt="" src="' + canvas.toDataURL("image/png") + '" />');
  }
  canvas.width = 0;
  canvas.height = 0;
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + escapeHtml(title) +
    '</title><style>@page{size:letter;margin:0}body{margin:0}img{display:block;width:100%;aspect-ratio:17/22;break-inside:avoid}img+img{break-before:page}</style></head><body>' +
    pages.join("") + '</body></html>';
  return printHtmlDocument(title, html);
}
