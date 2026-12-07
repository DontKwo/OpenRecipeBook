import type { Recipe } from "../recipe/types";
import { TOOLTIPS } from "../../config/tooltips";
import { PRINT_THEME_CSS } from "./printTheme";
import { printHtmlDocument, type PrintDocumentResult } from "./cookbookGenerator";

export function getRecipePrintHtml(recipe: Recipe): string {
  const metaParts: string[] = [];
  if (recipe.servings) metaParts.push(`Yield: ${recipe.servings} servings`);
  if (recipe.prepMinutes) metaParts.push(`Prep: ${recipe.prepMinutes} min`);
  if (recipe.cookMinutes) metaParts.push(`Cook: ${recipe.cookMinutes} min`);
  if (recipe.courses.length > 0) metaParts.push(`Course: ${recipe.courses.join(", ")}`);
  if (recipe.rating) metaParts.push(`Rating: ${recipe.rating}/5 stars`);

  const ingredientsHtml = recipe.ingredientGroups
    .map((g) => {
      const heading = g.heading ? `<div style="font-weight:600;margin-top:6pt;">${g.heading}</div>` : "";
      const items = g.items.map((i) => `<li>${i.raw}</li>`).join("");
      return `${heading}<ul>${items}</ul>`;
    })
    .join("");

  const directionsHtml = recipe.directionGroups
    .map((g) => {
      const heading = g.heading ? `<div style="font-weight:600;margin-top:6pt;">${g.heading}</div>` : "";
      const steps = g.steps.map((s) => `<li>${s.text}${s.note ? ` <em>(${s.note})</em>` : ""}</li>`).join("");
      return `${heading}<ol>${steps}</ol>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${recipe.title} - OpenRecipeBook</title>
  <style>
    ${PRINT_THEME_CSS}
    @page { margin: 1.2cm; size: auto; }
    body {
      font-family: "Georgia", "Times New Roman", serif;
      color: var(--hex-1a1a1a);
      line-height: 1.45;
      font-size: 10.5pt;
      margin: 0;
      padding: 0;
    }
    .header { margin-bottom: 10pt; }
    h1 {
      font-size: 20pt;
      margin: 0 0 4pt 0;
      color: var(--hex-1c3320);
    }
    .desc { font-style: italic; color: var(--hex-555555); margin: 0 0 6pt 0; font-size: 10pt; }
    .meta {
      font-size: 9pt;
      color: var(--hex-666666);
      border-top: var(--px-1) solid var(--hex-dddddd);
      border-bottom: var(--px-1) solid var(--hex-dddddd);
      padding: 4pt 0;
      margin-bottom: 12pt;
    }
    .grid { display: flex; gap: 20pt; }
    .col-ing { flex: 0 0 38%; }
    .col-dir { flex: 1; }
    h2 {
      font-size: 11pt;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin: 0 0 6pt 0;
      color: var(--hex-263e28);
      border-bottom: var(--px-1) solid var(--hex-eeeeee);
      padding-bottom: 2pt;
    }
    ul, ol { padding-left: 16pt; margin: 0 0 10pt 0; }
    li { margin-bottom: 4pt; }
    .notes {
      margin-top: 12pt;
      border-top: var(--px-1) solid var(--hex-dddddd);
      padding-top: 6pt;
      font-size: 9.5pt;
    }
    .footer {
      margin-top: 16pt;
      text-align: center;
      font-size: 8pt;
      color: var(--hex-999999);
      border-top: var(--px-1) solid var(--hex-eeeeee);
      padding-top: 4pt;
    }
    .print-toolbar {
      position: sticky;
      top: 0;
      left: 0;
      right: 0;
      background: var(--hex-1c3320);
      color: var(--hex-ffffff);
      padding: var(--px-10) var(--px-18);
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 99999;
      box-shadow: 0 var(--px-2) var(--px-10) var(--black-a025);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .print-toolbar-brand {
      font-size: var(--px-14);
      font-weight: 500;
    }
    .print-toolbar-actions {
      display: flex;
      gap: var(--px-8);
      align-items: center;
    }
    .print-toolbar .btn-print,
    .print-toolbar .btn-pdf,
    .print-toolbar .btn-close {
      cursor: pointer;
      font-family: inherit;
      border: var(--px-1) solid var(--white-a025);
      border-radius: var(--px-6);
      padding: var(--px-7) var(--px-14);
      font-size: var(--px-13);
      font-weight: 600;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      gap: var(--px-5);
    }
    .print-toolbar .btn-print {
      background: var(--hex-ca6531);
      color: var(--hex-ffffff);
    }
    .print-toolbar .btn-pdf {
      background: var(--hex-2e593b);
      color: var(--hex-ffffff);
    }
    .print-toolbar .btn-close {
      background: var(--white-a015);
      color: var(--hex-ffffff);
    }
    @media print {
      body { margin: 0; }
      .no-print, .print-toolbar {
        display: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="print-toolbar no-print">
    <div class="print-toolbar-brand">
      <strong>OpenRecipeBook</strong> &bull; Recipe Print Studio
    </div>
    <div class="print-toolbar-actions">
      <button type="button" class="btn-print" data-testid="print_studio.print" onclick="window.print()">Print</button>
      <button type="button" class="btn-pdf" data-testid="print_studio.save_pdf" onclick="window.print()" title="${TOOLTIPS.printSavePdf}">Save as PDF</button> // noqa: 23
      <button type="button" class="btn-close" data-testid="print_studio.close" onclick="window.close()">Close</button>
    </div>
  </div>
  <div class="header" style="padding: 16pt;">
    <h1>${recipe.title}</h1>
    ${recipe.description ? `<div class="desc">${recipe.description}</div>` : ""}
    <div class="meta">${metaParts.join(" &bull; ")}</div>
  </div>
  <div class="grid" style="padding: 0 16pt;">
    <div class="col-ing">
      <h2>Ingredients</h2>
      ${ingredientsHtml}
    </div>
    <div class="col-dir">
      <h2>Directions</h2>
      ${directionsHtml}
    </div>
  </div>
  ${recipe.notes ? `<div class="notes" style="margin: 12pt 16pt 0;"><strong>Cook's Notes:</strong> ${recipe.notes}</div>` : ""}
  <div class="footer" style="margin: 16pt 16pt 0;">OpenRecipeBook &bull; Free Personal Cookbook</div>
</body>
</html>`;
}

export async function printRecipeDocument(recipe: Recipe): Promise<PrintDocumentResult> {
  const html = getRecipePrintHtml(recipe);
  return printHtmlDocument(recipe.title, html);
}
