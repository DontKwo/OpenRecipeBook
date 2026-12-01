import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { resolveRecipeNutrition, type ResolvedRecipeNutrition } from "./cookbookNutrition";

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

export const PDF_PAGE_WIDTH = 612;
export const PDF_PAGE_HEIGHT = 792;
const MARGIN_X = 48;
const MARGIN_TOP = 54;
const MARGIN_BOTTOM = 50;
const CONTENT_WIDTH = PDF_PAGE_WIDTH - MARGIN_X * 2;
const MIN_Y = MARGIN_BOTTOM + 14;

const FRACTION_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\u00BD/g, "1/2"],
  [/\u00BC/g, "1/4"],
  [/\u00BE/g, "3/4"],
  [/\u2153/g, "1/3"],
  [/\u2154/g, "2/3"],
  [/\u215B/g, "1/8"],
  [/\u215C/g, "3/8"],
  [/\u215D/g, "5/8"],
  [/\u215E/g, "7/8"],
  [/\u00B0/g, " deg "],
  [/[\u2018\u2019]/g, "'"],
  [/[\u201C\u201D]/g, '"'],
  [/[\u2013\u2014]/g, "-"],
  [/\u2022/g, "*"]
];

/** Normalizes Unicode text to safe 7-bit printable ASCII for Type1 PDF fonts. */
export function sanitizePdfText(raw: string): string {
  let out = raw || "";
  for (const [pattern, replacement] of FRACTION_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out
    .replace(/\r?\n/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function estimateCharWidth(size: number, font: PdfFontKey): number {
  const coeff = font === "F2" ? 0.50 : font === "F4" ? 0.53 : font === "F5" ? 0.49 : 0.46;
  return size * coeff;
}

/** Wraps plain text to fit within the given PDF point width. */
export function wrapPdfText(text: string, maxWidthPt: number, size: number, font: PdfFontKey): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  const maxChars = Math.max(10, Math.floor(maxWidthPt / estimateCharWidth(size, font)));
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (`${current} ${word}`.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface PageCursor {
  pageIndex: number;
  y: number;
}

class DocumentCanvas {
  public readonly pages: LayoutPageData[] = [];

  constructor() {
    this.ensurePage(0);
  }

  public ensurePage(idx: number): LayoutPageData {
    while (this.pages.length <= idx) {
      this.pages.push({ pageNumber: this.pages.length + 1, ops: [], links: [] });
    }
    return this.pages[idx];
  }

  public addPage(): PageCursor {
    const nextIdx = this.pages.length;
    this.ensurePage(nextIdx);
    return { pageIndex: nextIdx, y: PDF_PAGE_HEIGHT - MARGIN_TOP };
  }

  public hasContent(pageIndex: number): boolean {
    return (this.pages[pageIndex]?.ops.length || 0) > 0;
  }

  public pushOp(pageIndex: number, op: PdfDrawOp): void {
    this.ensurePage(pageIndex).ops.push(op);
  }

  public pushLink(link: PdfLinkAnnotation): void {
    this.ensurePage(link.sourcePage - 1).links.push(link);
  }
}

interface RefTargets {
  recipeStartPage: Record<string, number>;
  nutritionAppendixPage: Record<string, number>;
  appendixStartPage: number | null;
}

function drawTextFlow(
  canvas: DocumentCanvas,
  cursor: PageCursor,
  text: string,
  x: number,
  maxWidth: number,
  font: PdfFontKey,
  size: number,
  leading: number,
  rgb: string
): PageCursor {
  const lines = wrapPdfText(text, maxWidth, size, font);
  let { pageIndex, y } = cursor;
  for (const line of lines) {
    if (y - leading < MIN_Y) {
      pageIndex += 1;
      canvas.ensurePage(pageIndex);
      y = PDF_PAGE_HEIGHT - MARGIN_TOP;
    }
    canvas.pushOp(pageIndex, { kind: "text", x, y, text: line, font, size, rgb });
    y -= leading;
  }
  return { pageIndex, y };
}

function renderIngredientsColumn(
  canvas: DocumentCanvas,
  startCursor: PageCursor,
  recipe: Recipe,
  x: number,
  width: number,
  baseSize: number
): PageCursor {
  let cur = drawTextFlow(canvas, startCursor, "INGREDIENTS", x, width, "F4", baseSize + 0.5, baseSize + 6, "0.149 0.243 0.157");
  canvas.pushOp(cur.pageIndex, {
    kind: "line",
    x1: x,
    y1: cur.y + 3,
    x2: x + width,
    y2: cur.y + 3,
    strokeRgb: "0.86 0.88 0.86",
    lineWidth: 0.7
  });
  cur.y -= 6;
  for (const group of recipe.ingredientGroups || []) {
    if (group.heading) {
      cur = drawTextFlow(canvas, cur, group.heading, x + 2, width - 2, "F2", baseSize, baseSize + 5, "0.2 0.25 0.2");
    }
    for (const item of group.items || []) {
      cur = drawTextFlow(canvas, cur, `* ${item.raw}`, x + 6, width - 6, "F1", baseSize, baseSize + 4.5, "0.12 0.14 0.13");
    }
    cur.y -= 4;
  }
  return cur;
}

function renderDirectionsColumn(
  canvas: DocumentCanvas,
  startCursor: PageCursor,
  recipe: Recipe,
  x: number,
  width: number,
  baseSize: number
): PageCursor {
  let cur = drawTextFlow(canvas, startCursor, "DIRECTIONS", x, width, "F4", baseSize + 0.5, baseSize + 6, "0.149 0.243 0.157");
  canvas.pushOp(cur.pageIndex, {
    kind: "line",
    x1: x,
    y1: cur.y + 3,
    x2: x + width,
    y2: cur.y + 3,
    strokeRgb: "0.86 0.88 0.86",
    lineWidth: 0.7
  });
  cur.y -= 6;
  for (const group of recipe.directionGroups || []) {
    if (group.heading) {
      cur = drawTextFlow(canvas, cur, group.heading, x + 2, width - 2, "F2", baseSize, baseSize + 5, "0.2 0.25 0.2");
    }
    group.steps.forEach((step, idx: number): void => {
      const note = step.note ? ` (${step.note})` : "";
      cur = drawTextFlow(canvas, cur, `${idx + 1}. ${step.text}${note}`, x + 6, width - 6, "F1", baseSize, baseSize + 4.5, "0.12 0.14 0.13");
      cur.y -= 3;
    });
  }
  return cur;
}

function executeLayoutPass(
  recipes: Recipe[],
  options: CookbookLayoutOptions,
  resolvedNutrition: Record<string, ResolvedRecipeNutrition>,
  targets: RefTargets,
  embeddedImages: Record<string, EmbeddedPdfImage>
): CookbookDocumentLayout {
  const baseSize = options.fontSize === "large" ? 12 : options.fontSize === "compact" ? 9.2 : 10.2;
  const canvas = new DocumentCanvas();
  const nextTargets: RefTargets = { recipeStartPage: {}, nutritionAppendixPage: {}, appendixStartPage: null };
  let cur: PageCursor = { pageIndex: 0, y: PDF_PAGE_HEIGHT - MARGIN_TOP };

  if (options.includeCover) {
    canvas.pushOp(cur.pageIndex, {
      kind: "rect",
      x: 34,
      y: 34,
      width: PDF_PAGE_WIDTH - 68,
      height: PDF_PAGE_HEIGHT - 68,
      strokeRgb: "0.82 0.85 0.82",
      lineWidth: 1
    });
    canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH / 2, y: 550, text: "OPENRECIPEBOOK COLLECTION", font: "F4", size: 9, rgb: "0.45 0.48 0.45", align: "center" });
    const titleLines = wrapPdfText(options.title || "OpenRecipeBook", CONTENT_WIDTH - 40, 26, "F2");
    let titleY = 505;
    for (const line of titleLines) {
      canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH / 2, y: titleY, text: line, font: "F2", size: 26, rgb: "0.110 0.200 0.125", align: "center" });
      titleY -= 32;
    }
    if (options.subtitle) {
      const subLines = wrapPdfText(options.subtitle, CONTENT_WIDTH - 60, 13, "F3");
      for (const sLine of subLines) {
        canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH / 2, y: titleY - 4, text: sLine, font: "F3", size: 13, rgb: "0.35 0.37 0.35", align: "center" });
        titleY -= 18;
      }
    }
    canvas.pushOp(cur.pageIndex, { kind: "line", x1: PDF_PAGE_WIDTH / 2 - 42, y1: titleY - 12, x2: PDF_PAGE_WIDTH / 2 + 42, y2: titleY - 12, strokeRgb: "0.792 0.396 0.192", lineWidth: 2.2 });
    if (options.author) {
      canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH / 2, y: titleY - 36, text: `Curated by ${sanitizePdfText(options.author)}`, font: "F2", size: 11, rgb: "0.22 0.24 0.22", align: "center" });
    }
    canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH / 2, y: titleY - 56, text: `${recipes.length} Recipe${recipes.length === 1 ? "" : "s"}`, font: "F5", size: 10, rgb: "0.45 0.47 0.45", align: "center" });
    if (recipes.length > 0 || options.includeToc) {
      cur = canvas.addPage();
    }
  }

  const appendixRecipes = options.includeNutrition ? recipes.filter((r) => Boolean(resolvedNutrition[r.id])) : [];

  if (options.includeToc && recipes.length > 0) {
    canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X, y: cur.y, text: "Table of Contents", font: "F2", size: 16, rgb: "0.110 0.200 0.125" });
    canvas.pushOp(cur.pageIndex, { kind: "line", x1: MARGIN_X, y1: cur.y - 8, x2: PDF_PAGE_WIDTH - MARGIN_X, y2: cur.y - 8, strokeRgb: "0.110 0.200 0.125", lineWidth: 1.6 });
    cur.y -= 28;
    recipes.forEach((recipe: Recipe, idx: number): void => {
      if (cur.y - 20 < MIN_Y) {
        cur = canvas.addPage();
      }
      const targetPage = targets.recipeStartPage[recipe.id] || cur.pageIndex + 2;
      const courseStr = recipe.courses.length > 0 ? recipe.courses.join(", ") : "";
      const ratingStr = options.includeRatings && recipe.rating > 0 ? ` [${recipe.rating}/5]` : "";
      const leftText = sanitizePdfText(`${idx + 1}. ${recipe.title}${courseStr ? ` - ${courseStr}` : ""}${ratingStr}`);
      const pageStr = `p. ${targetPage}`;
      canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X + 4, y: cur.y, text: leftText.slice(0, 74), font: "F1", size: 10.5, rgb: "0.12 0.15 0.13" });
      canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH - MARGIN_X - 4, y: cur.y, text: pageStr, font: "F4", size: 10, rgb: "0.110 0.200 0.125", align: "right" });
      canvas.pushOp(cur.pageIndex, { kind: "line", x1: MARGIN_X + 4, y1: cur.y - 5, x2: PDF_PAGE_WIDTH - MARGIN_X - 4, y2: cur.y - 5, strokeRgb: "0.90 0.90 0.90", lineWidth: 0.5 });
      canvas.pushLink({
        sourcePage: cur.pageIndex + 1,
        targetPage,
        targetY: PDF_PAGE_HEIGHT - MARGIN_TOP,
        targetAnchor: `recipe-${recipe.id}`,
        x: MARGIN_X,
        y: cur.y - 5,
        width: CONTENT_WIDTH,
        height: 16,
        label: recipe.title
      });
      cur.y -= 19;
    });

    if (appendixRecipes.length > 0) {
      if (cur.y - 22 < MIN_Y) cur = canvas.addPage();
      const appPage = targets.appendixStartPage || cur.pageIndex + 2;
      canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X + 4, y: cur.y - 2, text: "Appendix A: Nutrition Facts", font: "F2", size: 10.5, rgb: "0.792 0.396 0.192" });
      canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH - MARGIN_X - 4, y: cur.y - 2, text: `p. ${appPage}`, font: "F4", size: 10, rgb: "0.792 0.396 0.192", align: "right" });
      canvas.pushLink({
        sourcePage: cur.pageIndex + 1,
        targetPage: appPage,
        targetY: PDF_PAGE_HEIGHT - MARGIN_TOP,
        targetAnchor: "appendix-nutrition",
        x: MARGIN_X,
        y: cur.y - 7,
        width: CONTENT_WIDTH,
        height: 17,
        label: "Appendix A: Nutrition Facts"
      });
    }
    cur = canvas.addPage();
  }

  recipes.forEach((recipe: Recipe, rIdx: number): void => {
    if (rIdx > 0 && options.pageBreakAfterRecipe && canvas.hasContent(cur.pageIndex)) {
      cur = canvas.addPage();
    } else if (rIdx > 0) {
      if (cur.y - 80 < MIN_Y) {
        cur = canvas.addPage();
      } else {
        cur.y -= 12;
        canvas.pushOp(cur.pageIndex, { kind: "line", x1: MARGIN_X, y1: cur.y, x2: PDF_PAGE_WIDTH - MARGIN_X, y2: cur.y, strokeRgb: "0.84 0.86 0.84", lineWidth: 0.9 });
        cur.y -= 16;
      }
    }

    nextTargets.recipeStartPage[recipe.id] = cur.pageIndex + 1;
    const headerStartPage = cur.pageIndex;
    cur = drawTextFlow(canvas, cur, recipe.title, MARGIN_X, CONTENT_WIDTH - (options.includeRatings && recipe.rating ? 84 : 0), "F2", baseSize + 6.5, baseSize + 10, "0.110 0.200 0.125");
    if (options.includeRatings && recipe.rating > 0) {
      canvas.pushOp(headerStartPage, { kind: "stars", x: PDF_PAGE_WIDTH - MARGIN_X - 78, y: cur.y + baseSize + 10, rating: recipe.rating, size: 10 });
    }

    if (recipe.description) {
      cur = drawTextFlow(canvas, cur, recipe.description, MARGIN_X, CONTENT_WIDTH, "F3", baseSize, baseSize + 4.5, "0.35 0.37 0.35");
    }

    const metaParts: string[] = [];
    if (recipe.servings) metaParts.push(`Servings: ${recipe.servings}`);
    if (recipe.prepMinutes) metaParts.push(`Prep: ${recipe.prepMinutes}m`);
    if (recipe.cookMinutes) metaParts.push(`Cook: ${recipe.cookMinutes}m`);
    if (recipe.courses.length > 0) metaParts.push(`Course: ${recipe.courses.join(", ")}`);
    if (options.includeRatings && recipe.rating > 0) metaParts.push(`Rating: ${recipe.rating}/5`);

    if (metaParts.length > 0) {
      if (cur.y - 24 < MIN_Y) cur = canvas.addPage();
      canvas.pushOp(cur.pageIndex, { kind: "rect", x: MARGIN_X, y: cur.y - 14, width: CONTENT_WIDTH, height: 18, fillRgb: "0.955 0.968 0.955", strokeRgb: "0.87 0.90 0.87", lineWidth: 0.6 });
      canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X + 8, y: cur.y - 9, text: sanitizePdfText(metaParts.join("  |  ")), font: "F5", size: Math.max(8, baseSize - 1.2), rgb: "0.28 0.32 0.28" });
      cur.y -= 24;
    }

    const img = embeddedImages[recipe.id];
    if (options.includePhotos && img) {
      const aspect = img.height > 0 && img.width > 0 ? img.height / img.width : 0.6;
      const drawW = Math.min(280, CONTENT_WIDTH);
      const drawH = Math.min(132, drawW * aspect);
      const finalW = drawH / aspect;
      if (cur.y - drawH - 12 < MIN_Y) cur = canvas.addPage();
      const drawX = MARGIN_X + (CONTENT_WIDTH - finalW) / 2;
      canvas.pushOp(cur.pageIndex, { kind: "image", recipeId: recipe.id, x: drawX, y: cur.y - drawH, width: finalW, height: drawH });
      cur.y -= drawH + 12;
    }

    if (options.twoColumnLayout) {
      const leftWidth = 192;
      const rightX = MARGIN_X + leftWidth + 22;
      const rightWidth = CONTENT_WIDTH - leftWidth - 22;
      const startSectionPage = cur.pageIndex;
      const startY = cur.y;
      const leftEnd = renderIngredientsColumn(canvas, { pageIndex: startSectionPage, y: startY }, recipe, MARGIN_X, leftWidth, baseSize);
      const rightEnd = renderDirectionsColumn(canvas, { pageIndex: startSectionPage, y: startY }, recipe, rightX, rightWidth, baseSize);
      const endPage = Math.max(leftEnd.pageIndex, rightEnd.pageIndex);
      for (let p = startSectionPage; p <= endPage; p += 1) {
        const lineTop = p === startSectionPage ? startY + 2 : PDF_PAGE_HEIGHT - MARGIN_TOP;
        const bottomAtPage = p === endPage ? Math.max(MIN_Y, Math.min(leftEnd.pageIndex === p ? leftEnd.y : PDF_PAGE_HEIGHT, rightEnd.pageIndex === p ? rightEnd.y : PDF_PAGE_HEIGHT)) : MIN_Y;
        if (lineTop > bottomAtPage + 4) {
          canvas.pushOp(p, { kind: "line", x1: MARGIN_X + leftWidth + 11, y1: lineTop, x2: MARGIN_X + leftWidth + 11, y2: bottomAtPage, strokeRgb: "0.88 0.90 0.88", lineWidth: 0.7 });
        }
      }
      if (leftEnd.pageIndex > rightEnd.pageIndex) cur = leftEnd;
      else if (rightEnd.pageIndex > leftEnd.pageIndex) cur = rightEnd;
      else cur = { pageIndex: endPage, y: Math.min(leftEnd.y, rightEnd.y) };
    } else {
      cur = renderIngredientsColumn(canvas, cur, recipe, MARGIN_X, CONTENT_WIDTH, baseSize);
      cur.y -= 6;
      cur = renderDirectionsColumn(canvas, cur, recipe, MARGIN_X, CONTENT_WIDTH, baseSize);
    }

    if (options.includeNotes && recipe.notes) {
      cur.y -= 6;
      cur = drawTextFlow(canvas, cur, `Cook's Notes: ${recipe.notes}`, MARGIN_X + 8, CONTENT_WIDTH - 12, "F3", Math.max(8.8, baseSize - 0.5), baseSize + 4, "0.28 0.30 0.28");
    }

    if (options.includeNutrition && resolvedNutrition[recipe.id]) {
      const targetAppPage = targets.nutritionAppendixPage[recipe.id] || targets.appendixStartPage || cur.pageIndex + 2;
      const rectBottom = cur.y - 22;
      if (rectBottom >= 42) {
        cur.y -= 6;
      } else {
        cur = canvas.addPage();
        cur.y -= 6;
      }
      canvas.pushOp(cur.pageIndex, { kind: "rect", x: MARGIN_X, y: cur.y - 16, width: CONTENT_WIDTH, height: 20, fillRgb: "0.985 0.960 0.945", strokeRgb: "0.88 0.74 0.66", lineWidth: 0.7 });
      canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X + 8, y: cur.y - 10, text: `Nutrition Facts: See Appendix A (p. ${targetAppPage})`, font: "F4", size: 8.8, rgb: "0.70 0.32 0.14" });
      canvas.pushLink({
        sourcePage: cur.pageIndex + 1,
        targetPage: targetAppPage,
        targetY: PDF_PAGE_HEIGHT - MARGIN_TOP,
        targetAnchor: `appendix-nutrition-${recipe.id}`,
        x: MARGIN_X,
        y: cur.y - 16,
        width: CONTENT_WIDTH,
        height: 20,
        label: `Nutrition Appendix for ${recipe.title}`
      });
      cur.y -= 24;
    }
  });

  if (appendixRecipes.length > 0) {
    cur = canvas.addPage();
    nextTargets.appendixStartPage = cur.pageIndex + 1;
    canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X, y: cur.y, text: "APPENDIX A: NUTRITION FACTS", font: "F4", size: 15, rgb: "0.110 0.200 0.125" });
    canvas.pushOp(cur.pageIndex, { kind: "line", x1: MARGIN_X, y1: cur.y - 8, x2: PDF_PAGE_WIDTH - MARGIN_X, y2: cur.y - 8, strokeRgb: "0.792 0.396 0.192", lineWidth: 1.6 });
    cur.y -= 28;

    appendixRecipes.forEach((recipe: Recipe, idx: number): void => {
      const nut = resolvedNutrition[recipe.id];
      const boxHeight = 38 + Math.ceil(nut.entries.length / 2) * 14;
      if (cur.y - boxHeight < MIN_Y) {
        cur = canvas.addPage();
      }
      const boxTop = cur.y;
      nextTargets.nutritionAppendixPage[recipe.id] = cur.pageIndex + 1;
      const backPage = targets.recipeStartPage[recipe.id] || 1;
      canvas.pushOp(cur.pageIndex, { kind: "rect", x: MARGIN_X, y: boxTop - boxHeight, width: CONTENT_WIDTH, height: boxHeight, fillRgb: "0.975 0.980 0.975", strokeRgb: "0.84 0.87 0.84", lineWidth: 0.7 });
      canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X + 10, y: boxTop - 15, text: sanitizePdfText(`${idx + 1}. ${recipe.title}`).slice(0, 56), font: "F2", size: 10.5, rgb: "0.110 0.200 0.125" });
      canvas.pushOp(cur.pageIndex, { kind: "text", x: PDF_PAGE_WIDTH - MARGIN_X - 10, y: boxTop - 15, text: `Recipe: p. ${backPage}`, font: "F4", size: 8.8, rgb: "0.70 0.32 0.14", align: "right" });
      canvas.pushLink({
        sourcePage: cur.pageIndex + 1,
        targetPage: backPage,
        targetY: PDF_PAGE_HEIGHT - MARGIN_TOP,
        targetAnchor: `recipe-${recipe.id}`,
        x: MARGIN_X + CONTENT_WIDTH - 120,
        y: boxTop - 22,
        width: 120,
        height: 18,
        label: `Back to ${recipe.title}`
      });
      const noteLabel = nut.isEstimated ? `Estimated per serving (USDA, ${nut.servings} servings)` : `Nutrition label (${nut.servings} servings)`;
      canvas.pushOp(cur.pageIndex, { kind: "text", x: MARGIN_X + 10, y: boxTop - 27, text: noteLabel, font: "F3", size: 8.3, rgb: "0.42 0.44 0.42" });

      nut.entries.forEach((entry, nIdx: number): void => {
        const col = nIdx % 2;
        const row = Math.floor(nIdx / 2);
        const colX = MARGIN_X + 10 + col * (CONTENT_WIDTH / 2 - 4);
        const rowY = boxTop - 42 - row * 14;
        canvas.pushOp(cur.pageIndex, { kind: "text", x: colX, y: rowY, text: `${sanitizePdfText(entry.label)}: ${sanitizePdfText(entry.value)}`, font: "F5", size: 8.8, rgb: "0.18 0.20 0.19" });
      });

      cur.y = boxTop - boxHeight - 10;
    });
  }

  const totalPages = canvas.pages.length;
  const headerTitle = sanitizePdfText(options.title || "OpenRecipeBook");
  canvas.pages.forEach((page: LayoutPageData, idx: number): void => {
    if (idx > 0 || !options.includeCover) {
      page.ops.push({ kind: "text", x: MARGIN_X, y: PDF_PAGE_HEIGHT - 28, text: headerTitle, font: "F5", size: 8.2, rgb: "0.48 0.50 0.48" });
      page.ops.push({ kind: "text", x: PDF_PAGE_WIDTH - MARGIN_X, y: PDF_PAGE_HEIGHT - 28, text: `Page ${idx + 1} of ${totalPages}`, font: "F5", size: 8.2, rgb: "0.48 0.50 0.48", align: "right" });
    }
    page.ops.push({ kind: "text", x: MARGIN_X, y: 24, text: "OpenRecipeBook", font: "F5", size: 8, rgb: "0.52 0.54 0.52" });
    page.ops.push({ kind: "text", x: PDF_PAGE_WIDTH - MARGIN_X, y: 24, text: `${idx + 1}`, font: "F4", size: 8.5, rgb: "0.35 0.38 0.35", align: "right" });
  });

  return {
    pageWidth: PDF_PAGE_WIDTH,
    pageHeight: PDF_PAGE_HEIGHT,
    pages: canvas.pages,
    recipeStartPage: nextTargets.recipeStartPage,
    nutritionAppendixPage: nextTargets.nutritionAppendixPage,
    appendixStartPage: nextTargets.appendixStartPage,
    resolvedNutrition
  };
}

/** Computes exact two-pass cookbook pagination, columns, images, ratings, and Nutrition Appendix links. */
export function buildCookbookDocumentLayout(
  recipes: Recipe[],
  options: CookbookLayoutOptions,
  userIngredients: DictionaryIngredient[] = [],
  embeddedImages: Record<string, EmbeddedPdfImage> = {}
): CookbookDocumentLayout {
  const resolvedNutrition: Record<string, ResolvedRecipeNutrition> = {};
  if (options.includeNutrition) {
    for (const r of recipes) {
      const resolved = resolveRecipeNutrition(r, userIngredients);
      if (resolved) resolvedNutrition[r.id] = resolved;
    }
  }

  const seedTargets: RefTargets = { recipeStartPage: {}, nutritionAppendixPage: {}, appendixStartPage: null };
  const pass1 = executeLayoutPass(recipes, options, resolvedNutrition, seedTargets, embeddedImages);
  return executeLayoutPass(
    recipes,
    options,
    resolvedNutrition,
    {
      recipeStartPage: pass1.recipeStartPage,
      nutritionAppendixPage: pass1.nutritionAppendixPage,
      appendixStartPage: pass1.appendixStartPage
    },
    embeddedImages
  );
}
