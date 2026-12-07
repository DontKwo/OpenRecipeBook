import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { CANVAS_WHITE } from "../../styles/palette";
import { resolvePhotoUrl } from "../recipe/photoPipeline";
import {
  buildCookbookDocumentLayout,
  PDF_PAGE_HEIGHT,
  PDF_PAGE_WIDTH,
  sanitizePdfText,
  type CookbookDocumentLayout,
  type CookbookLayoutOptions,
  type EmbeddedPdfImage,
  type PdfDrawOp,
  type PdfFontKey
} from "./pdfLayout";

export { sanitizePdfText };

function escapePdfLiteral(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function estimateTextWidthPt(text: string, size: number, font: PdfFontKey): number {
  const coeff = font === "F2" ? 0.49 : font === "F4" ? 0.52 : font === "F5" ? 0.47 : 0.44;
  return text.length * size * coeff;
}

function drawStarPolygon(cx: number, cy: number, outerR: number, filled: boolean): string[] {
  const innerR = outerR * 0.42;
  const pts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    pts.push(`${px.toFixed(2)} ${py.toFixed(2)} ${i === 0 ? "m" : "l"}`);
  }
  return [
    "q",
    filled ? "0.84 0.54 0.12 rg" : "0.82 0.84 0.82 RG 0.7 w",
    ...pts,
    filled ? "f" : "s",
    "Q"
  ];
}

function renderDrawOp(op: PdfDrawOp, imageAliasMap: Map<string, string>): string[] {
  if (op.kind === "rect") {
    const lines = ["q"];
    if (op.fillRgb) lines.push(`${op.fillRgb} rg`);
    if (op.strokeRgb) lines.push(`${op.strokeRgb} RG`);
    lines.push(`${(op.lineWidth ?? 0.8).toFixed(2)} w`);
    lines.push(`${op.x.toFixed(2)} ${op.y.toFixed(2)} ${op.width.toFixed(2)} ${op.height.toFixed(2)} re`);
    if (op.fillRgb && op.strokeRgb) lines.push("B");
    else if (op.fillRgb) lines.push("f");
    else lines.push("S");
    lines.push("Q");
    return lines;
  }

  if (op.kind === "line") {
    return [
      "q",
      `${op.strokeRgb} RG`,
      `${op.lineWidth.toFixed(2)} w`,
      `${op.x1.toFixed(2)} ${op.y1.toFixed(2)} m`,
      `${op.x2.toFixed(2)} ${op.y2.toFixed(2)} l`,
      "S",
      "Q"
    ];
  }

  if (op.kind === "text") {
    const clean = sanitizePdfText(op.text);
    if (!clean) return [];
    let x = op.x;
    const estWidth = estimateTextWidthPt(clean, op.size, op.font);
    if (op.align === "center") {
      x -= estWidth / 2;
    } else if (op.align === "right") {
      x -= estWidth;
    }
    return [
      "BT",
      `/${op.font} ${op.size.toFixed(2)} Tf`,
      `${op.rgb} rg`,
      `1 0 0 1 ${Math.max(18, x).toFixed(2)} ${op.y.toFixed(2)} Tm`,
      `(${escapePdfLiteral(clean)}) Tj`,
      "ET"
    ];
  }

  if (op.kind === "stars") {
    const out: string[] = [];
    const r = op.size * 0.45;
    const step = op.size * 1.15;
    const count = Math.min(5, Math.max(0, Math.round(op.rating)));
    for (let i = 0; i < 5; i += 1) {
      out.push(...drawStarPolygon(op.x + r + i * step, op.y + r * 0.6, r, i < count));
    }
    return out;
  }

  if (op.kind === "image") {
    const alias = imageAliasMap.get(op.recipeId);
    if (!alias) return [];
    return [
      "q",
      `${op.width.toFixed(2)} 0 0 ${op.height.toFixed(2)} ${op.x.toFixed(2)} ${op.y.toFixed(2)} cm`,
      `/${alias} Do`,
      "Q"
    ];
  }

  return [];
}

function concatBinaryParts(parts: Array<string | Uint8Array>, encoder: TextEncoder): Uint8Array {
  const encoded: Uint8Array[] = parts.map((p) => (typeof p === "string" ? encoder.encode(p) : p));
  const totalLen = encoded.reduce((sum, arr) => sum + arr.byteLength, 0);
  const combined = new Uint8Array(totalLen);
  let cursor = 0;
  for (const chunk of encoded) {
    combined.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return combined;
}

/** Loads recipe cover photos into JPEG byte payloads in DOM environments. */
export async function loadEmbeddedPdfImages(
  recipes: Recipe[],
  includePhotos: boolean
): Promise<Record<string, EmbeddedPdfImage>> {
  const out: Record<string, EmbeddedPdfImage> = {};
  if (!includePhotos || typeof document === "undefined" || typeof Image === "undefined") {
    return out;
  }

  await Promise.all(
    recipes.map(async (recipe: Recipe): Promise<void> => {
      const url = resolvePhotoUrl(recipe.photoIds?.[0]);
      if (!url) return;
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject): void => {
          const el = new Image();
          if (/^https?:\/\//i.test(url)) {
            el.crossOrigin = "anonymous";
            el.referrerPolicy = "no-referrer";
          }
          el.onload = (): void => resolve(el);
          el.onerror = (): void => reject(new Error("Image load failed"));
          el.src = url;
        });

        const w = Math.min(900, img.naturalWidth || 640);
        const aspect = img.naturalHeight > 0 && img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 0.66;
        const h = Math.max(1, Math.round(w * aspect));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = CANVAS_WHITE;
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        const base64 = dataUrl.split(",")[1];
        if (!base64) return;
        const bin = atob(base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) {
          bytes[i] = bin.charCodeAt(i);
        }
        out[recipe.id] = { recipeId: recipe.id, jpegBytes: bytes, width: w, height: h, previewSrc: url };
      } catch {
        // Cross-origin blocked external photos remain available in HTML preview without blocking PDF generation
      }
    })
  );
  return out;
}

/** Emits a binary PDF-1.4 cookbook matching preview layout, columns, images, and clickable Appendix links. */
export function generateCookbookPdfFromLayout(
  layout: CookbookDocumentLayout,
  embeddedImages: Record<string, EmbeddedPdfImage> = {}
): Uint8Array {
  const encoder = new TextEncoder();
  const objectBodies: Array<string | Uint8Array> = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3..7: Type1 Serif & Sans Fonts
  objectBodies.push("<< /Type /Catalog /Pages 2 0 R >>");
  objectBodies.push(""); // Placeholder updated once page IDs are allocated
  objectBodies.push("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>");
  objectBodies.push("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>");
  objectBodies.push("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>");
  objectBodies.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  objectBodies.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");

  const imageObjMap = new Map<string, { objId: number; alias: string }>();
  const imageAliasMap = new Map<string, string>();
  let imgSeq = 1;
  for (const [recipeId, img] of Object.entries(embeddedImages)) {
    if (img.jpegBytes.byteLength === 0) continue;
    const alias = `Im${imgSeq}`;
    imgSeq += 1;
    const objId = objectBodies.length + 1;
    const header = `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpegBytes.byteLength} >>\nstream\n`;
    objectBodies.push(concatBinaryParts([header, img.jpegBytes, "\nendstream"], encoder));
    imageObjMap.set(recipeId, { objId, alias });
    imageAliasMap.set(recipeId, alias);
  }

  const pageCount = Math.max(1, layout.pages.length);
  const firstPageObjId = objectBodies.length + 1;
  const pageObjIds: number[] = [];
  for (let i = 0; i < pageCount; i += 1) {
    pageObjIds.push(firstPageObjId + i);
    objectBodies.push(""); // Reserve Page object slot so internal GoTo /Dest references resolve cleanly
  }
  objectBodies[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`;

  const xObjDictEntries = Array.from(imageObjMap.values())
    .map(({ objId, alias }) => `/${alias} ${objId} 0 R`)
    .join(" ");
  const xObjResource = xObjDictEntries ? `/XObject << ${xObjDictEntries} >>` : "";

  layout.pages.forEach((page, idx: number): void => {
    const pageObjId = pageObjIds[idx];
    const streamLines: string[] = [];
    for (const op of page.ops) {
      streamLines.push(...renderDrawOp(op, imageAliasMap));
    }
    const streamText = streamLines.join("\n");
    const streamLen = encoder.encode(streamText).byteLength;
    const contentObjId = objectBodies.length + 1;
    objectBodies.push(`<< /Length ${streamLen} >>\nstream\n${streamText}\nendstream`);

    const annotIds: number[] = [];
    for (const link of page.links) {
      const targetIdx = Math.min(pageObjIds.length - 1, Math.max(0, link.targetPage - 1));
      const targetPageObjId = pageObjIds[targetIdx];
      const annotObjId = objectBodies.length + 1;
      const x1 = link.x.toFixed(2);
      const y1 = link.y.toFixed(2);
      const x2 = (link.x + link.width).toFixed(2);
      const y2 = (link.y + link.height).toFixed(2);
      objectBodies.push(
        `<< /Type /Annot /Subtype /Link /Rect [${x1} ${y1} ${x2} ${y2}] /Border [0 0 0] /Dest [${targetPageObjId} 0 R /XYZ 0 ${link.targetY.toFixed(1)} 0] >>`
      );
      annotIds.push(annotObjId);
    }

    const annotsEntry = annotIds.length > 0 ? `/Annots [${annotIds.map((id) => `${id} 0 R`).join(" ")}]` : "";
    objectBodies[pageObjId - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R >> ${xObjResource} >> ${annotsEntry} /Contents ${contentObjId} 0 R >>`;
  });

  const binaryParts: Array<string | Uint8Array> = ["%PDF-1.4\n%\xFF\xFF\xFF\xFF\n"];
  let byteOffset = concatBinaryParts(binaryParts, encoder).byteLength;
  const offsets: number[] = [0];

  objectBodies.forEach((body, idx: number): void => {
    const objId = idx + 1;
    offsets.push(byteOffset);
    const prefix = `${objId} 0 obj\n`;
    const suffix = "\nendobj\n";
    binaryParts.push(prefix, body, suffix);
    const bodyLen = typeof body === "string" ? encoder.encode(body).byteLength : body.byteLength;
    byteOffset += encoder.encode(prefix).byteLength + bodyLen + encoder.encode(suffix).byteLength;
  });

  const xrefOffset = byteOffset;
  const xrefRows: string[] = ["xref\n", `0 ${objectBodies.length + 1}\n`, "0000000000 65535 f \n"];
  for (let i = 1; i <= objectBodies.length; i += 1) {
    xrefRows.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objectBodies.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  binaryParts.push(xrefRows.join(""), trailer);

  return concatBinaryParts(binaryParts, encoder);
}

/** Generates a valid PDF-1.4 binary byte array for the given recipes and options. */
export function generateCookbookPdf(
  recipes: Recipe[],
  options: CookbookLayoutOptions,
  userIngredients: DictionaryIngredient[] = [],
  embeddedImages: Record<string, EmbeddedPdfImage> = {}
): Uint8Array {
  const layout = buildCookbookDocumentLayout(recipes, options, userIngredients, embeddedImages);
  return generateCookbookPdfFromLayout(layout, embeddedImages);
}

/** Asynchronously prepares embedded recipe photos before emitting the PDF binary. */
export async function generateCookbookPdfAsync(
  recipes: Recipe[],
  options: CookbookLayoutOptions,
  userIngredients: DictionaryIngredient[] = []
): Promise<{ bytes: Uint8Array; layout: CookbookDocumentLayout }> {
  const images = await loadEmbeddedPdfImages(recipes, options.includePhotos);
  const layout = buildCookbookDocumentLayout(recipes, options, userIngredients, images);
  return {
    bytes: generateCookbookPdfFromLayout(layout, images),
    layout
  };
}
