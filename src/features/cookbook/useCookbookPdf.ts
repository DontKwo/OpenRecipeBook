import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import type { Recipe, DictionaryIngredient } from "../../domain/recipe/types";
import type { CookbookLayoutOptions, CookbookDocumentLayout } from "../../domain/export/pdfLayoutTypes";
import type { PdfPhotoCache } from "../../domain/export/pdfGenerator";

export interface CookbookPdfRequest {
  recipes: Recipe[];
  options: CookbookLayoutOptions;
  userIngredients: DictionaryIngredient[];
}

export interface CookbookPdf {
  bytes: Uint8Array;
  layout: CookbookDocumentLayout;
  document: PDFDocumentProxy;
  missingPhotos: number;
}

export interface CookbookPdfResult {
  request: CookbookPdfRequest;
  pdf?: CookbookPdf;
  error?: string;
}

export function useCookbookPdf(request: CookbookPdfRequest | null): CookbookPdfResult | null {
  const [result, setResult] = useState<CookbookPdfResult | null>(null);
  const photos = useRef<PdfPhotoCache>(new Map());
  useEffect((): (() => void) | undefined => {
    if (!request) return;
    let active = true;
    let loading: PDFDocumentLoadingTask | undefined;
    const { recipes, options, userIngredients } = request;
    const prepare = async (): Promise<void> => {
      try {
        const [{ generateCookbookPdfAsync }, { openCookbookPdf }] = await Promise.all([
          import("../../domain/export/pdfGenerator"), import("./pdfReader")
        ]);
        if (!active) return;
        const generated = await generateCookbookPdfAsync(recipes, options, userIngredients, photos.current);
        if (!active) return;
        loading = openCookbookPdf(generated.bytes);
        const document = await loading.promise;
        if (active) setResult({ request, pdf: { ...generated, document } });
      } catch (error: unknown) {
        if (active) setResult({ request, error: error instanceof Error ? error.message : String(error) });
      }
    };
    const start = window.setTimeout((): void => { void prepare(); }, 100);
    return (): void => {
      active = false;
      window.clearTimeout(start);
      if (loading) void loading.destroy().catch((): void => {});
    };
  }, [request]);
  return result?.request === request ? result : null;
}
