import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { resolvePhotoUrl } from "../recipe/photoPipeline";
import { TOOLTIPS } from "../../config/tooltips";
import { PRINT_THEME_CSS, PRINT_TOOLBAR_CSS, buildPrintToolbarHtml } from "./printTheme";
import { buildCookbookDocumentLayout } from "./pdfLayout";
import {
  generateCookbookMarkdown,
  generateCookbookText,
  makeAnchorId,
  printHtmlDocument,
  renderRatingStarsText,
  type CookbookOptions,
  type PrintDocumentResult
} from "./cookbookTextExports";

export {
  generateCookbookMarkdown,
  generateCookbookText,
  printHtmlDocument,
  type CookbookOptions,
  type PrintDocumentResult
};

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderRatingStarsHtml(rating: number): string {
  const count = Math.min(5, Math.max(0, Math.round(rating)));
  const stars: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    const fill = i < count ? "var(--hex-d68a1f)" : "none";
    const stroke = i < count ? "var(--hex-d68a1f)" : "var(--hex-c5cac5)";
    stars.push(
      `<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" style="vertical-align:calc(var(--px-1) * -1);margin-right:var(--px-1)"><polygon points="12,2 15.1,8.5 22,9.3 17,14.1 18.3,21 12,17.6 5.7,21 7,14.1 2,9.3 8.9,8.5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/></svg>`
    );
  }
  return `${stars.join("")} ${count}/5`;
}

function renderStaticExportLink(href: string, className: string, bodyHtml: string): string {
  return `<a data-testid="print_studio.doc_link" class="${className}" href="${href}">${bodyHtml}</a>`;
}

/** Generates standalone printable HTML cookbook matching PDF pagination, TOC links, and Nutrition Appendix. */
export function generateCookbookHtml(
  recipes: Recipe[],
  options: CookbookOptions,
  userIngredients: DictionaryIngredient[] = [],
  includeToolbar: boolean = true
): string {
  const fontPt =
    options.fontSize === "large" ? "13pt" : options.fontSize === "compact" ? "9.5pt" : "11pt";
  const layout = buildCookbookDocumentLayout(recipes, { ...options, nutritionPlacement: "appendix" }, userIngredients);
  const showRatings = Boolean(options.includeRatings);

  const coverHtml = options.includeCover
    ? `<div class="cover page-break">
        <div class="cover-inner">
          <div class="cover-badge">OpenRecipeBook Collection</div>
          <h1 class="cover-title">${escapeHtml(options.title)}</h1>
          ${options.subtitle ? `<p class="cover-subtitle">${escapeHtml(options.subtitle)}</p>` : ""}
          <div class="cover-divider"></div>
          ${options.author ? `<p class="cover-author">Curated by ${escapeHtml(options.author)}</p>` : ""}
          <p class="cover-meta">${recipes.length} Recipe${recipes.length === 1 ? "" : "s"} &bull; ${new Date().toLocaleDateString(undefined, { year: "numeric", month: "long" })}</p>
        </div>
      </div>`
    : "";

  const appendixRecipes = options.includeNutrition
    ? recipes.filter((r) => Boolean(layout.resolvedNutrition[r.id]))
    : [];

  const tocHtml = options.includeToc
    ? `<div class="toc page-break">
        <h2 class="toc-title">Table of Contents</h2>
        <div className="toc-list">
          ${recipes
            .map((rec, idx) => {
              const anchor = makeAnchorId("recipe", rec.id, idx);
              const pageNum = layout.recipeStartPage[rec.id] || idx + 1;
              const ratingPart = showRatings && rec.rating > 0 ? ` <span class="toc-rating">${renderRatingStarsHtml(rec.rating)}</span>` : "";
              const inner = `<span class="toc-num">${idx + 1}.</span><span class="toc-name"><strong>${escapeHtml(rec.title)}</strong>${ratingPart}</span><span class="toc-dots"></span><span class="toc-course">${escapeHtml(rec.courses.join(", ") || "General")}</span><span class="toc-page">p. ${pageNum}</span>`;
              return renderStaticExportLink(`#${anchor}`, "toc-item", inner);
            })
            .join("")}
          ${
            appendixRecipes.length > 0 && layout.appendixStartPage
              ? renderStaticExportLink(
                "#appendix-nutrition",
                "toc-item toc-item-appendix",
                `<span class="toc-num">A.</span><span class="toc-name"><strong>Appendix A: Nutrition Facts</strong></span><span class="toc-dots"></span><span class="toc-course">Reference</span><span class="toc-page">p. ${layout.appendixStartPage}</span>`
              )
              : ""
          }
        </div>
      </div>`
    : "";

  const recipesHtml = recipes
    .map((rec, idx) => {
      const anchor = makeAnchorId("recipe", rec.id, idx);
      const appendixAnchor = makeAnchorId("appendix-nutrition", rec.id, idx);
      const metaParts: string[] = [];
      if (rec.servings) metaParts.push(`Yield: ${rec.servings} servings`);
      if (rec.prepMinutes) metaParts.push(`Prep: ${rec.prepMinutes} min`);
      if (rec.cookMinutes) metaParts.push(`Cook: ${rec.cookMinutes} min`);
      if (rec.courses.length > 0) metaParts.push(`Course: ${escapeHtml(rec.courses.join(", "))}`);
      if (showRatings && rec.rating > 0) metaParts.push(`Rating: ${renderRatingStarsText(rec.rating)}`);

      const photoUrl = resolvePhotoUrl(rec.photoIds?.[0]);
      const photoHtml =
        options.includePhotos && photoUrl
          ? `<div class="recipe-photo-wrap"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(rec.title)}" referrerpolicy="no-referrer" class="recipe-photo" /></div>`
          : "";

      const ingHtml = rec.ingredientGroups
        .map((group) => {
          const heading = group.heading ? `<div class="group-heading">${escapeHtml(group.heading)}</div>` : "";
          const items = group.items.map((item) => `<li>${escapeHtml(item.raw)}</li>`).join("");
          return `${heading}<ul>${items}</ul>`;
        })
        .join("");

      const dirHtml = rec.directionGroups
        .map((group) => {
          const heading = group.heading ? `<div class="group-heading">${escapeHtml(group.heading)}</div>` : "";
          const steps = group.steps
            .map((step) => `<li>${escapeHtml(step.text)}${step.note ? ` <em class="step-note">(${escapeHtml(step.note)})</em>` : ""}</li>`)
            .join("");
          return `${heading}<ol>${steps}</ol>`;
        })
        .join("");

      const notesHtml =
        options.includeNotes && rec.notes
          ? `<div class="recipe-notes"><strong>Cook's Notes:</strong> ${escapeHtml(rec.notes)}</div>`
          : "";

      const appPage = layout.nutritionAppendixPage[rec.id];
      const nutritionRefHtml =
        options.includeNutrition && layout.resolvedNutrition[rec.id]
          ? `<div class="recipe-nutrition-ref">
              <strong>Nutrition Facts:</strong>
              ${renderStaticExportLink(`#${appendixAnchor}`, "appendix-ref-link", `See Appendix A: Nutrition Facts (p. ${appPage || layout.appendixStartPage || ""})`)}
            </div>`
          : "";

      const bodyContent = options.twoColumnLayout
        ? `<div class="grid">
            <div class="col-ing">
              <h3>Ingredients</h3>
              ${ingHtml}
            </div>
            <div class="col-dir">
              <h3>Directions</h3>
              ${dirHtml}
            </div>
          </div>`
        : `<div class="single-column">
            <h3>Ingredients</h3>
            ${ingHtml}
            <h3 style="margin-top: 14pt;">Directions</h3>
            ${dirHtml}
          </div>`;

      const breakClass = options.pageBreakAfterRecipe && idx < recipes.length - 1 ? "page-break" : "";

      return `<article id="${anchor}" class="recipe ${breakClass} avoid-break">
        <header class="recipe-header">
          <div class="recipe-title-row">
            <h2>${escapeHtml(rec.title)}</h2>
            ${showRatings && rec.rating > 0 ? `<span class="recipe-rating-badge">${renderRatingStarsHtml(rec.rating)}</span>` : ""}
          </div>
          ${rec.description ? `<p class="recipe-desc">${escapeHtml(rec.description)}</p>` : ""}
          <div class="recipe-meta">${metaParts.join(" &bull; ")}</div>
        </header>
        ${photoHtml}
        ${bodyContent}
        ${notesHtml}
        ${nutritionRefHtml}
      </article>`;
    })
    .join("");

  const appendixHtml =
    appendixRecipes.length > 0
      ? `<section id="appendix-nutrition" class="appendix">
          <h2 class="toc-title">Appendix A: Nutrition Facts</h2>
          <div class="appendix-list">
            ${recipes
              .map((rec, idx) => {
                const nut = layout.resolvedNutrition[rec.id];
                if (!nut) return "";
                const recipeAnchor = makeAnchorId("recipe", rec.id, idx);
                const appAnchor = makeAnchorId("appendix-nutrition", rec.id, idx);
                const recipePage = layout.recipeStartPage[rec.id] || idx + 1;
                const subtitle = nut.isEstimated
                  ? `Estimated per serving (USDA, ${nut.servings} servings)`
                  : `Nutrition label (${nut.servings} servings)`;
                return `<div id="${appAnchor}" class="appendix-card avoid-break">
                  <div class="appendix-card-header">
                    <strong>${idx + 1}. ${escapeHtml(rec.title)}</strong>
                    ${renderStaticExportLink(`#${recipeAnchor}`, "appendix-back", `Recipe: p. ${recipePage}`)}
                  </div>
                  <div class="appendix-card-sub">${escapeHtml(subtitle)}</div>
                  <div class="appendix-grid">
                    ${nut.entries
                      .map((entry) => `<div class="appendix-cell"><span>${escapeHtml(entry.label)}:</span> <strong>${escapeHtml(entry.value)}</strong></div>`)
                      .join("")}
                  </div>
                </div>`;
              })
              .join("")}
          </div>
        </section>`
      : "";

  const toolbarHtml = includeToolbar
    ? buildPrintToolbarHtml(escapeHtml(options.title), TOOLTIPS.printSavePdf)
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    ${PRINT_THEME_CSS}
    @page { margin: 1.4cm; size: auto; }
    body {
      font-family: "Georgia", "Times New Roman", serif;
      color: var(--hex-1a1a1a);
      background: var(--hex-ffffff);
      line-height: 1.45;
      font-size: ${fontPt};
      margin: 0;
      padding: 0;
    }
    .page-wrap { max-width: var(--px-740); margin: 0 auto; padding: 18pt 20pt; }
    .cover {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 460pt;
      text-align: center;
      padding: 36pt 20pt;
      border: var(--px-1) solid var(--hex-d5dbd5);
      margin-bottom: 18pt;
    }
    .cover-inner { max-width: 520pt; }
    .cover-badge {
      font-family: system-ui, sans-serif;
      font-size: 9pt;
      letter-spacing: 0.08em;
      color: var(--hex-777777);
      margin-bottom: 12pt;
    }
    .cover-title {
      font-size: 28pt;
      margin: 0 0 10pt 0;
      color: var(--hex-1c3320);
      line-height: 1.2;
    }
    .cover-subtitle {
      font-size: 13pt;
      color: var(--hex-555555);
      font-style: italic;
      margin: 0 0 20pt 0;
    }
    .cover-divider {
      width: 60pt;
      height: 2.5pt;
      background: var(--hex-ca6531);
      margin: 0 auto 20pt auto;
    }
    .cover-author { font-size: 11pt; color: var(--hex-333333); margin: 0 0 8pt 0; font-weight: 600; }
    .cover-meta { font-family: system-ui, sans-serif; font-size: 9.5pt; color: var(--hex-777777); margin: 0; }
    .toc { padding: 16pt 0; }
    .toc-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 16pt;
      color: var(--hex-1c3320);
      border-bottom: 2pt solid var(--hex-1c3320);
      padding-bottom: 6pt;
      margin-bottom: 14pt;
    }
    .toc-item {
      display: flex;
      align-items: baseline;
      gap: 6pt;
      margin-bottom: 7pt;
      font-size: 10.5pt;
      color: inherit;
      text-decoration: none;
    }
    .toc-item:hover { color: var(--hex-ca6531); }
    .toc-item-appendix { margin-top: 10pt; color: var(--hex-b4501f); }
    .toc-num { color: var(--hex-888888); width: 22pt; font-size: 9.5pt; flex-shrink: 0; }
    .toc-rating { font-size: 9pt; color: var(--hex-c77b16); margin-left: 6pt; }
    .toc-dots { flex: 1; border-bottom: var(--px-1) dotted var(--hex-cccccc); margin: 0 4pt; }
    .toc-course { color: var(--hex-666666); font-size: 9pt; font-style: italic; flex-shrink: 0; }
    .toc-page { font-family: system-ui, sans-serif; font-weight: 700; font-size: 9.5pt; color: var(--hex-1c3320); flex-shrink: 0; }
    .recipe {
      padding-top: 14pt;
      margin-bottom: 24pt;
      border-top: var(--px-1) solid var(--hex-dddddd);
    }
    .recipe-header { margin-bottom: 10pt; }
    .recipe-title-row { display: flex; justify-content: space-between; align-items: baseline; gap: 10pt; }
    .recipe-header h2 {
      font-size: 18pt;
      margin: 0 0 4pt 0;
      color: var(--hex-1c3320);
    }
    .recipe-rating-badge { font-family: system-ui, sans-serif; font-size: 9.5pt; color: var(--hex-c77b16); font-weight: 700; white-space: nowrap; }
    .recipe-desc {
      font-style: italic;
      color: var(--hex-555555);
      font-size: 9.5pt;
      margin: 0 0 6pt 0;
    }
    .recipe-meta {
      font-family: system-ui, sans-serif;
      font-size: 8.5pt;
      color: var(--hex-444444);
      background: var(--hex-f4f7f4);
      border: var(--px-1) solid var(--hex-dfe6df);
      border-radius: 3pt;
      padding: 5pt 8pt;
    }
    .recipe-photo-wrap { margin: 10pt 0; text-align: center; }
    .recipe-photo {
      max-height: 170pt;
      max-width: 100%;
      object-fit: cover;
      border-radius: 4pt;
    }
    .grid { display: grid; grid-template-columns: 38% 1fr; gap: 20pt; align-items: start; }
    .col-ing { border-right: var(--px-1) solid var(--hex-e4eae4); padding-right: 12pt; }
    .col-dir { min-width: 0; }
    h3 {
      font-family: system-ui, sans-serif;
      font-size: 10pt;
      letter-spacing: 0.02em;
      margin: 10pt 0 6pt 0;
      color: var(--hex-263e28);
      border-bottom: var(--px-1) solid var(--hex-eeeeee);
      padding-bottom: 2pt;
    }
    .group-heading { font-weight: 600; font-size: 9.5pt; margin-top: 6pt; }
    ul, ol { padding-left: 16pt; margin: 0 0 8pt 0; }
    li { margin-bottom: 4pt; }
    .step-note { color: var(--hex-666666); font-size: 9pt; }
    .recipe-notes {
      margin-top: 10pt;
      border-top: var(--px-1) dashed var(--hex-dddddd);
      padding-top: 6pt;
      font-size: 9.5pt;
      color: var(--hex-444444);
    }
    .recipe-nutrition-ref {
      margin-top: 10pt;
      padding: 6pt 10pt;
      background: var(--hex-fbf5f1);
      border: var(--px-1) solid var(--hex-e7cab9);
      border-radius: 3pt;
      font-family: system-ui, sans-serif;
      font-size: 8.8pt;
      color: var(--hex-7c3818);
    }
    .recipe-nutrition-ref a { color: var(--hex-b4501f); font-weight: 700; text-decoration: underline; }
    .appendix { border-top: 2pt solid var(--hex-ca6531); padding-top: 16pt; margin-top: 24pt; page-break-before: always; break-before: page; }
    .appendix-list { display: flex; flex-direction: column; gap: 10pt; }
    .appendix-card { background: var(--hex-f8faf8); border: var(--px-1) solid var(--hex-d7e0d7); border-radius: 4pt; padding: 10pt 12pt; }
    .appendix-card-header { display: flex; justify-content: space-between; align-items: baseline; gap: 8pt; margin-bottom: 2pt; color: var(--hex-1c3320); font-size: 10.5pt; }
    .appendix-back { font-family: system-ui, sans-serif; font-size: 8.5pt; font-weight: 700; color: var(--hex-b4501f); text-decoration: underline; }
    .appendix-card-sub { font-size: 8.5pt; color: var(--hex-666666); font-style: italic; margin-bottom: 8pt; }
    .appendix-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4pt 16pt; font-family: system-ui, sans-serif; font-size: 9pt; }
    .page-break { page-break-after: always; break-after: page; }
    .avoid-break { page-break-inside: avoid; break-inside: avoid; }
    ${PRINT_TOOLBAR_CSS}
    @media print {
      body { margin: 0; }
      .page-wrap { max-width: none; padding: 0; }
      .recipe { border-top: none; }
      .no-print, .print-toolbar { display: none !important; }
    }
  </style>
</head>
<body>
  ${toolbarHtml}
  <div class="page-wrap">
    ${coverHtml}
    ${tocHtml}
    ${recipesHtml}
    ${appendixHtml}
  </div>
</body>
</html>`;
}

/** Prints the complete formatted cookbook HTML document. */
export async function printCookbookDocument(
  recipes: Recipe[],
  options: CookbookOptions,
  userIngredients: DictionaryIngredient[] = []
): Promise<PrintDocumentResult> {
  const html = generateCookbookHtml(recipes, options, userIngredients, true);
  return printHtmlDocument(options.title || "OpenRecipeBook Cookbook", html);
}
