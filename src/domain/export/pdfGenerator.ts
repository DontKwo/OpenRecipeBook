import type { Recipe } from "../recipe/types";
import type { CookbookOptions } from "./cookbookGenerator";

type PdfFontKey = "F1" | "F2" | "F3";

interface TextStyle {
  font: PdfFontKey;
  size: number;
  leading: number;
  indent: number;
}

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN_X = 50;
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 54;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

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

// Normalize Unicode text to safe 7-bit printable ASCII for standard Type1 PDF fonts.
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

function escapePdfLiteral(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function estimateCharWidth(fontSize: number, bold: boolean): number {
  return fontSize * (bold ? 0.54 : 0.49);
}

function wrapText(text: string, maxWidthPt: number, fontSize: number, bold: boolean): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  const charW = estimateCharWidth(fontSize, bold);
  const maxChars = Math.max(12, Math.floor(maxWidthPt / charW));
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
  if (current) {
    lines.push(current);
  }
  return lines;
}

class PdfPageBuilder {
  public readonly pages: string[] = [];
  private ops: string[] = [];
  private cursorY: number = PAGE_HEIGHT - MARGIN_TOP;

  constructor() {
    this.startPage();
  }

  public startPage(): void {
    if (this.ops.length > 0 || this.pages.length > 0) {
      if (this.ops.length > 0) {
        this.pages.push(this.ops.join("\n"));
      }
    }
    this.ops = [];
    this.cursorY = PAGE_HEIGHT - MARGIN_TOP;
  }

  public hasContentOnCurrentPage(): boolean {
    return this.ops.length > 0;
  }

  public ensureSpace(neededHeight: number): void {
    if (this.cursorY - neededHeight < MARGIN_BOTTOM) {
      this.startPage();
    }
  }

  public addSpacer(points: number): void {
    this.cursorY -= points;
  }

  public addRule(colorRgb: string = "0.75 0.78 0.76"): void {
    this.ensureSpace(12);
    const y = this.cursorY.toFixed(1);
    this.ops.push(`${colorRgb} RG 0.6 w ${MARGIN_X} ${y} m ${(PAGE_WIDTH - MARGIN_X).toFixed(1)} ${y} l S 0 0 0 RG`);
    this.cursorY -= 10;
  }

  public drawTextAt(x: number, y: number, text: string, font: PdfFontKey, size: number, colorRgb: string = "0.1 0.12 0.1"): void {
    const clean = escapePdfLiteral(sanitizePdfText(text));
    if (!clean) return;
    this.ops.push(`BT ${colorRgb} rg /${font} ${size} Tf 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${clean}) Tj ET`);
  }

  public addParagraph(text: string, style: TextStyle, colorRgb: string = "0.1 0.12 0.1"): void {
    const availWidth = CONTENT_WIDTH - style.indent;
    const lines = wrapText(text, availWidth, style.size, style.font === "F2");
    for (const line of lines) {
      this.ensureSpace(style.leading);
      this.drawTextAt(MARGIN_X + style.indent, this.cursorY, line, style.font, style.size, colorRgb);
      this.cursorY -= style.leading;
    }
  }

  public finalize(title: string): string[] {
    if (this.ops.length > 0 || this.pages.length === 0) {
      this.pages.push(this.ops.join("\n"));
    }
    const total = this.pages.length;
    const footerLabel = sanitizePdfText(title);
    return this.pages.map((pageBody: string, idx: number): string => {
      const footerLeft = `BT 0.45 0.45 0.45 rg /F1 8 Tf 1 0 0 1 ${MARGIN_X} 26 Tm (${escapePdfLiteral(footerLabel)}) Tj ET`;
      const footerRight = `BT 0.45 0.45 0.45 rg /F1 8 Tf 1 0 0 1 ${PAGE_WIDTH - MARGIN_X - 54} 26 Tm (Page ${idx + 1} of ${total}) Tj ET`;
      return `${pageBody}\n${footerLeft}\n${footerRight}`;
    });
  }
}

// Generate a valid PDF-1.4 binary byte array for the given recipes and options.
export function generateCookbookPdf(recipes: Recipe[], options: CookbookOptions): Uint8Array {
  const baseSize = options.fontSize === "large" ? 12.5 : options.fontSize === "compact" ? 9.5 : 10.5;
  const builder = new PdfPageBuilder();

  if (options.includeCover) {
    builder.addSpacer(140);
    builder.addParagraph(
      options.title || "OpenRecipeBook",
      { font: "F2", size: 24, leading: 30, indent: 0 },
      "0.11 0.2 0.12"
    );
    if (options.subtitle) {
      builder.addSpacer(6);
      builder.addParagraph(options.subtitle, { font: "F3", size: 13, leading: 18, indent: 0 }, "0.35 0.35 0.35");
    }
    builder.addSpacer(14);
    builder.addRule("0.79 0.39 0.19");
    if (options.author) {
      builder.addParagraph(`Curated by ${options.author}`, { font: "F1", size: 11, leading: 16, indent: 0 });
    }
    builder.addParagraph(
      `${recipes.length} Recipe${recipes.length === 1 ? "" : "s"}`,
      { font: "F1", size: 10, leading: 15, indent: 0 },
      "0.4 0.4 0.4"
    );
    if (recipes.length > 0) {
      builder.startPage();
    }
  }

  if (options.includeToc && recipes.length > 0) {
    builder.addParagraph("Table of Contents", { font: "F2", size: 16, leading: 22, indent: 0 }, "0.11 0.2 0.12");
    builder.addRule();
    recipes.forEach((recipe: Recipe, idx: number): void => {
      const course = recipe.courses.length > 0 ? ` (${recipe.courses.join(", ")})` : "";
      builder.addParagraph(`${idx + 1}. ${recipe.title}${course}`, {
        font: "F1",
        size: baseSize,
        leading: baseSize + 5,
        indent: 8
      });
    });
    builder.startPage();
  }

  recipes.forEach((recipe: Recipe, rIdx: number): void => {
    if (rIdx > 0 && options.pageBreakAfterRecipe && builder.hasContentOnCurrentPage()) {
      builder.startPage();
    } else if (rIdx > 0) {
      builder.addSpacer(10);
      builder.addRule();
    }

    builder.addParagraph(recipe.title, { font: "F2", size: baseSize + 6, leading: baseSize + 10, indent: 0 }, "0.11 0.2 0.12");
    if (recipe.description) {
      builder.addParagraph(recipe.description, { font: "F3", size: baseSize, leading: baseSize + 4, indent: 0 }, "0.35 0.35 0.35");
    }

    const metaParts: string[] = [];
    if (recipe.servings) metaParts.push(`Servings: ${recipe.servings}`);
    if (recipe.prepMinutes) metaParts.push(`Prep: ${recipe.prepMinutes}m`);
    if (recipe.cookMinutes) metaParts.push(`Cook: ${recipe.cookMinutes}m`);
    if (recipe.courses.length > 0) metaParts.push(`Course: ${recipe.courses.join(", ")}`);
    if (metaParts.length > 0) {
      builder.addParagraph(metaParts.join(" | "), { font: "F1", size: Math.max(8.5, baseSize - 1), leading: baseSize + 3, indent: 0 }, "0.4 0.4 0.4");
    }

    builder.addSpacer(6);
    builder.addParagraph("INGREDIENTS", { font: "F2", size: baseSize + 0.5, leading: baseSize + 5, indent: 0 }, "0.15 0.24 0.16");
    for (const group of recipe.ingredientGroups || []) {
      if (group.heading) {
        builder.addParagraph(group.heading, { font: "F2", size: baseSize, leading: baseSize + 4, indent: 6 });
      }
      for (const item of group.items || []) {
        builder.addParagraph(`* ${item.raw}`, { font: "F1", size: baseSize, leading: baseSize + 4.5, indent: 12 });
      }
    }

    builder.addSpacer(6);
    builder.addParagraph("DIRECTIONS", { font: "F2", size: baseSize + 0.5, leading: baseSize + 5, indent: 0 }, "0.15 0.24 0.16");
    for (const group of recipe.directionGroups || []) {
      if (group.heading) {
        builder.addParagraph(group.heading, { font: "F2", size: baseSize, leading: baseSize + 4, indent: 6 });
      }
      group.steps.forEach((step, sIdx: number): void => {
        const note = step.note ? ` (${step.note})` : "";
        builder.addParagraph(`${sIdx + 1}. ${step.text}${note}`, {
          font: "F1",
          size: baseSize,
          leading: baseSize + 4.5,
          indent: 12
        });
      });
    }

    if (options.includeNotes && recipe.notes) {
      builder.addSpacer(4);
      builder.addParagraph(`Cook's Notes: ${recipe.notes}`, { font: "F3", size: baseSize - 0.5, leading: baseSize + 4, indent: 0 }, "0.3 0.3 0.3");
    }

    if (options.includeNutrition && recipe.nutrition) {
      const nutParts = Object.entries(recipe.nutrition)
        .filter(([, val]) => val !== undefined)
        .map(([key, val]) => `${key}: ${val}`);
      if (nutParts.length > 0) {
        builder.addParagraph(`Nutrition: ${nutParts.join(" | ")}`, {
          font: "F1",
          size: Math.max(8.5, baseSize - 1),
          leading: baseSize + 3,
          indent: 0
        }, "0.4 0.4 0.4");
      }
    }
  });

  const streams = builder.finalize(options.title || "OpenRecipeBook");
  const objects: string[] = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3..5: Fonts, Obj 6+: Page and Content pairs
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");

  const firstPageObjId = 6;
  const pageKids: string[] = [];
  for (let i = 0; i < streams.length; i += 1) {
    const pageObjId = firstPageObjId + i * 2;
    pageKids.push(`${pageObjId} 0 R`);
  }
  objects.push(`<< /Type /Pages /Kids [${pageKids.join(" ")}] /Count ${streams.length} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");

  const encoder = new TextEncoder();
  streams.forEach((streamText: string, idx: number): void => {
    const pageObjId = firstPageObjId + idx * 2;
    const contentObjId = pageObjId + 1;
    const streamBytes = encoder.encode(streamText).length;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    objects.push(`<< /Length ${streamBytes} >>\nstream\n${streamText}\nendstream`);
  });

  const chunks: string[] = ["%PDF-1.4\n"];
  const offsets: number[] = [0];
  let byteOffset = encoder.encode(chunks[0]).length;

  objects.forEach((objBody: string, idx: number): void => {
    const objId = idx + 1;
    const entry = `${objId} 0 obj\n${objBody}\nendobj\n`;
    offsets.push(byteOffset);
    chunks.push(entry);
    byteOffset += encoder.encode(entry).length;
  });

  const xrefOffset = byteOffset;
  const xrefRows: string[] = ["xref\n", `0 ${objects.length + 1}\n`, "0000000000 65535 f \n"];
  for (let i = 1; i <= objects.length; i += 1) {
    xrefRows.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(xrefRows.join(""), trailer);

  return encoder.encode(chunks.join(""));
}
