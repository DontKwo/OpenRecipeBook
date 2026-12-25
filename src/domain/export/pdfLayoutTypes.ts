import type { ResolvedRecipeNutrition } from "./cookbookNutrition";

export type PdfFontKey = "F1" | "F2" | "F3" | "F4" | "F5";

export type OutputFormat = "pdf" | "print" | "html" | "md" | "txt";

export interface CookbookLayoutOptions {
  title: string;
  subtitle: string;
  author: string;
  includeCover: boolean;
  includeToc: boolean;
  includeNotes: boolean;
  includeNutrition: boolean;
  includePhotos: boolean;
  includeRatings?: boolean;
  twoColumnLayout: boolean;
  pageBreakAfterRecipe: boolean;
  fontSize: "compact" | "standard" | "large";
}

export interface EmbeddedPdfImage {
  recipeId: string;
  jpegBytes: Uint8Array;
  width: number;
  height: number;
  previewSrc?: string;
}

export interface PdfDrawRect {
  kind: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  fillRgb?: string;
  strokeRgb?: string;
  lineWidth?: number;
}

export interface PdfDrawLine {
  kind: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeRgb: string;
  lineWidth: number;
}

export interface PdfDrawText {
  kind: "text";
  x: number;
  y: number;
  text: string;
  font: PdfFontKey;
  size: number;
  rgb: string;
  align?: "left" | "center" | "right";
  boxWidth?: number;
}

export interface PdfDrawImage {
  kind: "image";
  recipeId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfDrawStars {
  kind: "stars";
  x: number;
  y: number;
  rating: number;
  size: number;
}

export interface PdfLinkAnnotation {
  sourcePage: number;
  targetPage: number;
  targetY: number;
  targetAnchor: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}

export type PdfDrawOp = PdfDrawRect | PdfDrawLine | PdfDrawText | PdfDrawImage | PdfDrawStars;

export interface LayoutPageData {
  pageNumber: number;
  ops: PdfDrawOp[];
  links: PdfLinkAnnotation[];
}

export interface CookbookDocumentLayout {
  pageWidth: number;
  pageHeight: number;
  pages: LayoutPageData[];
  recipeStartPage: Record<string, number>;
  nutritionAppendixPage: Record<string, number>;
  appendixStartPage: number | null;
  resolvedNutrition: Record<string, ResolvedRecipeNutrition>;
}
