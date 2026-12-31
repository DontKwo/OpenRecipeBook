import { Encodings, Font } from "@pdf-lib/standard-fonts";
import type { PdfFontKey } from "./pdfLayoutTypes";

export const PDF_FONTS = {
  F1: "Times-Roman",
  F2: "Times-Bold",
  F3: "Times-Italic",
  F4: "Helvetica-Bold",
  F5: "Helvetica"
} as const;

const winAnsi = Encodings.WinAnsi;

export function getPdfFontWidths(font: PdfFontKey): number[] {
  const metrics = Font.load(PDF_FONTS[font]);
  const widths = new Array<number>(224).fill(0);
  for (const point of winAnsi.supportedCodePoints) {
    const { code, name } = winAnsi.encodeUnicodeCodePoint(point);
    if (code >= 32) widths[code - 32] = metrics.getWidthOfGlyph(name) ?? 500;
  }
  return widths;
}

export function sanitizePdfText(text: string): string {
  return Array.from(text.normalize("NFC").replace(/\s+/gu, " ").trim(), (char: string): string => {
    if (winAnsi.canEncodeUnicodeCodePoint(char.codePointAt(0)!)) return char;
    return char.normalize("NFKD").replace(/⁄/g, "/").replace(/[^\x20-\x7e]/g, "") || "?";
  }).join("");
}

export function measurePdfText(text: string, size: number, font: PdfFontKey): number {
  const metrics = Font.load(PDF_FONTS[font]);
  let width = 0;
  for (const char of text) {
    const glyph = winAnsi.encodeUnicodeCodePoint(char.codePointAt(0)!);
    width += metrics.getWidthOfGlyph(glyph.name) ?? 500;
  }
  return width * size / 1000;
}

export function escapePdfLiteral(text: string): string {
  return Array.from(text, (char: string): string => {
    const { code } = winAnsi.encodeUnicodeCodePoint(char.codePointAt(0)!);
    return code > 126 || char === "(" || char === ")" || char === "\\" ? `\\${code.toString(8).padStart(3, "0")}` : char;
  }).join("");
}
