import type { ResolvedRecipeNutrition } from "./cookbookNutrition";

export type PdfFontKey = "F1" | "F2" | "F3" | "F4" | "F5";

export type OutputFormat = "pdf" | "print" | "html" | "md" | "txt";
export type PdfFontPreset = "compact" | "standard" | "large";
export type PdfFontSection = "cover" | "contents" | "title" | "details" | "ingredients" | "directions" | "notes" | "nutrition";

export const PDF_FONT_SECTIONS: ReadonlyArray<{ id: PdfFontSection; label: string; min: number; max: number }> = [
  { id: "cover", label: "Cover title", min: 16, max: 48 },
  { id: "contents", label: "Contents", min: 8, max: 20 },
  { id: "title", label: "Recipe title", min: 12, max: 36 },
  { id: "details", label: "Description & details", min: 8, max: 20 },
  { id: "ingredients", label: "Ingredients", min: 8, max: 20 },
  { id: "directions", label: "Directions", min: 8, max: 20 },
  { id: "notes", label: "Cook's notes", min: 8, max: 20 },
  { id: "nutrition", label: "Nutrition", min: 8, max: 20 }
];

const PDF_FONT_PRESETS: Record<PdfFontPreset, Record<PdfFontSection, number>> = {
  compact: { cover: 32, contents: 10, title: 21, details: 9, ingredients: 10, directions: 10, notes: 9, nutrition: 9 },
  standard: { cover: 38, contents: 12, title: 26, details: 11, ingredients: 12, directions: 12, notes: 11, nutrition: 11 },
  large: { cover: 44, contents: 15, title: 32, details: 13, ingredients: 15, directions: 15, notes: 13, nutrition: 13 }
};

export function getPdfFontSize(section: PdfFontSection, preset: PdfFontPreset, overrides?: Partial<Record<PdfFontSection, number>>): number {
  const limit = PDF_FONT_SECTIONS.find(({ id }): boolean => id === section)!;
  const value = overrides?.[section];
  return value !== undefined && Number.isFinite(value) ? Math.min(limit.max, Math.max(limit.min, value)) : PDF_FONT_PRESETS[preset][section];
}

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
  fontSize: PdfFontPreset;
  sectionFontSizes?: Partial<Record<PdfFontSection, number>>;
  nutritionPlacement?: "inline" | "appendix";
}

export interface EmbeddedPdfImage {
  recipeId: string;
  jpegBytes: Uint8Array;
  width: number;
  height: number;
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
