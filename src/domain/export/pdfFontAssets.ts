import { zlibSync } from "fflate";
import serif from "pdfjs-dist/standard_fonts/FoxitSerif.pfb?url&no-inline";
import serifBold from "pdfjs-dist/standard_fonts/FoxitSerifBold.pfb?url&no-inline";
import serifItalic from "pdfjs-dist/standard_fonts/FoxitSerifItalic.pfb?url&no-inline";
import sans from "pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url&no-inline";
import sansBold from "pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf?url&no-inline";
import type { PdfFontKey } from "./pdfLayoutTypes";

const fontUrls: Record<PdfFontKey, string> = { F1: serif, F2: serifBold, F3: serifItalic, F4: sansBold, F5: sans };

export interface PdfFontProgram {
  compressed: Uint8Array;
  length: number;
  format: "cff" | "truetype";
  name: string;
}

const fontMetadata: Record<PdfFontKey, Pick<PdfFontProgram, "format" | "name">> = {
  F1: { format: "cff", name: "ChromSerifOTF" },
  F2: { format: "cff", name: "ChromSerifOTF-Bold" },
  F3: { format: "cff", name: "ChromSerifOTF-Italic" },
  F4: { format: "truetype", name: "LiberationSans-Bold" },
  F5: { format: "truetype", name: "LiberationSans" }
};

let pendingFonts: Promise<Record<PdfFontKey, PdfFontProgram>> | undefined;

export function loadPdfFontPrograms(): Promise<Record<PdfFontKey, PdfFontProgram>> {
  pendingFonts ??= Promise.all((Object.entries(fontUrls) as Array<[PdfFontKey, string]>).map(async ([key, url]): Promise<[PdfFontKey, PdfFontProgram]> => { // noqa: 125
    const response = await fetch(url);
    if (!response.ok) throw new Error("Unable to load PDF fonts");
    const bytes = new Uint8Array(await response.arrayBuffer());
    return [key, { ...fontMetadata[key], compressed: zlibSync(bytes), length: bytes.length }];
  })).then((entries): Record<PdfFontKey, PdfFontProgram> => Object.fromEntries(entries) as Record<PdfFontKey, PdfFontProgram>)
    .catch((error: unknown): never => {
      pendingFonts = undefined;
      throw error;
    });
  return pendingFonts;
}
