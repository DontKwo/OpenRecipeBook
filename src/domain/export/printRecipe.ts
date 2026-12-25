import type { Recipe } from "../recipe/types";
import { TOOLTIPS } from "../../config/tooltips";
import { PRINT_THEME_CSS, PRINT_TOOLBAR_CSS, buildPrintToolbarHtml } from "./printTheme";
import { printHtmlDocument, type PrintDocumentResult } from "./cookbookGenerator";

export function getRecipePrintHtml(recipe: Recipe): string {
  const metaParts: string[] = [];
  if (recipe.servings) metaParts.push(`Yield: ${recipe.servings} servings`);
  if (recipe.prepMinutes) metaParts.push(`Prep: ${recipe.prepMinutes} min`);
  if (recipe.cookMinutes) metaParts.push(`Cook: ${recipe.cookMinutes} min`);
  if (recipe.courses.length > 0) metaParts.push(`Course: ${recipe.courses.join(", ")}`);
  if (recipe.rating) metaParts.push(`Rating: ${recipe.rating}/5 stars`);

  const ingredientsHtml = recipe.ingredientGroups
    .map((group) => {
      const heading = group.heading ? `<div style="font-weight:600;margin-top:6pt;">${group.heading}</div>` : "";
      const items = group.items.map((item) => `<li>${item.raw}</li>`).join("");
      return `${heading}<ul>${items}</ul>`;
    })
    .join("");

  const directionsHtml = recipe.directionGroups
    .map((group) => {
      const heading = group.heading ? `<div style="font-weight:600;margin-top:6pt;">${group.heading}</div>` : "";
      const steps = group.steps.map((step) => `<li>${step.text}${step.note ? ` <em>(${step.note})</em>` : ""}</li>`).join("");
      return `${heading}<ol>${steps}</ol>`;
    })
    .join("");

  const toolbarHtml = buildPrintToolbarHtml("Recipe Print Studio", TOOLTIPS.printSavePdf);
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
      letter-spacing: 0.02em;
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
    ${PRINT_TOOLBAR_CSS}
    @media print {
      body { margin: 0; }
      .no-print, .print-toolbar {
        display: none !important;
      }
    }
  </style>
</head>
<body>
  ${toolbarHtml}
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
