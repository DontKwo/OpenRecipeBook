import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { resolvePhotoUrl } from "../recipe/photoPipeline";
import { buildCookbookDocumentLayout, type CookbookLayoutOptions } from "./pdfLayout";

export type CookbookOptions = CookbookLayoutOptions;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function makeAnchorId(prefix: string, id: string, index: number): string {
  const safe = id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${prefix}-${safe || index + 1}`;
}

function renderRatingStarsHtml(rating: number): string {
  const count = Math.min(5, Math.max(0, Math.round(rating)));
  const stars: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    const fill = i < count ? "#d68a1f" : "none";
    const stroke = i < count ? "#d68a1f" : "#c5cac5";
    stars.push(
      `<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" style="vertical-align:-1px;margin-right:1px"><polygon points="12,2 15.1,8.5 22,9.3 17,14.1 18.3,21 12,17.6 5.7,21 7,14.1 2,9.3 8.9,8.5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/></svg>`
    );
  }
  return `${stars.join("")} ${count}/5`;
}

function renderRatingStarsText(rating: number): string {
  const count = Math.min(5, Math.max(0, Math.round(rating)));
  return `${count}/5 stars`;
}

function renderStaticExportLink(href: string, className: string, bodyHtml: string): string {
  return `<a
    data-testid="print_studio.doc_link"
    class="${className}"
    href="${href}"
  >${bodyHtml}</a>`;
}

/** Generates standalone printable HTML cookbook matching PDF pagination, TOC links, and Nutrition Appendix. */
export function generateCookbookHtml(
  recipes: Recipe[],
  options: CookbookOptions,
  userIngredients: DictionaryIngredient[] = [],
  includeToolbar = true
): string {
  const fontPt =
    options.fontSize === "large" ? "13pt" : options.fontSize === "compact" ? "9.5pt" : "11pt";
  const layout = buildCookbookDocumentLayout(recipes, options, userIngredients);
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
        <div class="toc-list">
          ${recipes
            .map((r, idx) => {
              const anchor = makeAnchorId("recipe", r.id, idx);
              const pageNum = layout.recipeStartPage[r.id] || idx + 1;
              const ratingPart = showRatings && r.rating > 0 ? ` <span class="toc-rating">${renderRatingStarsHtml(r.rating)}</span>` : "";
              const inner = `<span class="toc-num">${idx + 1}.</span><span class="toc-name"><strong>${escapeHtml(r.title)}</strong>${ratingPart}</span><span class="toc-dots"></span><span class="toc-course">${escapeHtml(r.courses.join(", ") || "General")}</span><span class="toc-page">p. ${pageNum}</span>`;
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
    .map((r, idx) => {
      const anchor = makeAnchorId("recipe", r.id, idx);
      const appendixAnchor = makeAnchorId("appendix-nutrition", r.id, idx);
      const metaParts: string[] = [];
      if (r.servings) metaParts.push(`Yield: ${r.servings} servings`);
      if (r.prepMinutes) metaParts.push(`Prep: ${r.prepMinutes} min`);
      if (r.cookMinutes) metaParts.push(`Cook: ${r.cookMinutes} min`);
      if (r.courses.length > 0) metaParts.push(`Course: ${escapeHtml(r.courses.join(", "))}`);
      if (showRatings && r.rating > 0) metaParts.push(`Rating: ${renderRatingStarsText(r.rating)}`);

      const photoUrl = resolvePhotoUrl(r.photoIds?.[0]);
      const photoHtml =
        options.includePhotos && photoUrl
          ? `<div class="recipe-photo-wrap"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(r.title)}" referrerpolicy="no-referrer" class="recipe-photo" /></div>`
          : "";

      const ingHtml = r.ingredientGroups
        .map((g) => {
          const heading = g.heading ? `<div class="group-heading">${escapeHtml(g.heading)}</div>` : "";
          const items = g.items.map((i) => `<li>${escapeHtml(i.raw)}</li>`).join("");
          return `${heading}<ul>${items}</ul>`;
        })
        .join("");

      const dirHtml = r.directionGroups
        .map((g) => {
          const heading = g.heading ? `<div class="group-heading">${escapeHtml(g.heading)}</div>` : "";
          const steps = g.steps
            .map((s) => `<li>${escapeHtml(s.text)}${s.note ? ` <em class="step-note">(${escapeHtml(s.note)})</em>` : ""}</li>`)
            .join("");
          return `${heading}<ol>${steps}</ol>`;
        })
        .join("");

      const notesHtml =
        options.includeNotes && r.notes
          ? `<div class="recipe-notes"><strong>Cook's Notes:</strong> ${escapeHtml(r.notes)}</div>`
          : "";

      const appPage = layout.nutritionAppendixPage[r.id];
      const nutritionRefHtml =
        options.includeNutrition && layout.resolvedNutrition[r.id]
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
            <h2>${escapeHtml(r.title)}</h2>
            ${showRatings && r.rating > 0 ? `<span class="recipe-rating-badge">${renderRatingStarsHtml(r.rating)}</span>` : ""}
          </div>
          ${r.description ? `<p class="recipe-desc">${escapeHtml(r.description)}</p>` : ""}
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
              .map((r, idx) => {
                const nut = layout.resolvedNutrition[r.id];
                if (!nut) return "";
                const recipeAnchor = makeAnchorId("recipe", r.id, idx);
                const appAnchor = makeAnchorId("appendix-nutrition", r.id, idx);
                const recipePage = layout.recipeStartPage[r.id] || idx + 1;
                const subtitle = nut.isEstimated
                  ? `Estimated per serving (USDA, ${nut.servings} servings)`
                  : `Nutrition label (${nut.servings} servings)`;
                return `<div id="${appAnchor}" class="appendix-card avoid-break">
                  <div class="appendix-card-header">
                    <strong>${idx + 1}. ${escapeHtml(r.title)}</strong>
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
    ? `<div class="print-toolbar no-print">
    <div class="print-toolbar-brand">
      <strong>OpenRecipeBook</strong> &bull; ${escapeHtml(options.title)}
    </div>
    <div class="print-toolbar-actions">
      <span class="btn-print" onclick="window.print()">Print</span>
      <span class="btn-pdf" onclick="window.print()" title="In printer destination, choose 'Save as PDF'">Save as PDF</span>
      <span class="btn-close" onclick="window.close()">Close</span>
    </div>
  </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    @page { margin: 1.4cm; size: auto; }
    body {
      font-family: "Georgia", "Times New Roman", serif;
      color: #1a1a1a;
      background: #ffffff;
      line-height: 1.45;
      font-size: ${fontPt};
      margin: 0;
      padding: 0;
    }
    .page-wrap { max-width: 740px; margin: 0 auto; padding: 18pt 20pt; }
    .cover {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 460pt;
      text-align: center;
      padding: 36pt 20pt;
      border: 1px solid #d5dbd5;
      margin-bottom: 18pt;
    }
    .cover-inner { max-width: 520pt; }
    .cover-badge {
      font-family: system-ui, sans-serif;
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.15em;
      color: #777;
      margin-bottom: 12pt;
    }
    .cover-title {
      font-size: 28pt;
      margin: 0 0 10pt 0;
      color: #1c3320;
      line-height: 1.2;
    }
    .cover-subtitle {
      font-size: 13pt;
      color: #555;
      font-style: italic;
      margin: 0 0 20pt 0;
    }
    .cover-divider {
      width: 60pt;
      height: 2.5pt;
      background: #ca6531;
      margin: 0 auto 20pt auto;
    }
    .cover-author { font-size: 11pt; color: #333; margin: 0 0 8pt 0; font-weight: 600; }
    .cover-meta { font-family: system-ui, sans-serif; font-size: 9.5pt; color: #777; margin: 0; }
    .toc { padding: 16pt 0; }
    .toc-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 16pt;
      color: #1c3320;
      border-bottom: 2pt solid #1c3320;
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
    .toc-item:hover { color: #ca6531; }
    .toc-item-appendix { margin-top: 10pt; color: #b4501f; }
    .toc-num { color: #888; width: 22pt; font-size: 9.5pt; flex-shrink: 0; }
    .toc-rating { font-size: 9pt; color: #c77b16; margin-left: 6pt; }
    .toc-dots { flex: 1; border-bottom: 1px dotted #ccc; margin: 0 4pt; }
    .toc-course { color: #666; font-size: 9pt; font-style: italic; flex-shrink: 0; }
    .toc-page { font-family: system-ui, sans-serif; font-weight: 700; font-size: 9.5pt; color: #1c3320; flex-shrink: 0; }
    .recipe {
      padding-top: 14pt;
      margin-bottom: 24pt;
      border-top: 1px solid #ddd;
    }
    .recipe-header { margin-bottom: 10pt; }
    .recipe-title-row { display: flex; justify-content: space-between; align-items: baseline; gap: 10pt; }
    .recipe-header h2 {
      font-size: 18pt;
      margin: 0 0 4pt 0;
      color: #1c3320;
    }
    .recipe-rating-badge { font-family: system-ui, sans-serif; font-size: 9.5pt; color: #c77b16; font-weight: 700; white-space: nowrap; }
    .recipe-desc {
      font-style: italic;
      color: #555;
      font-size: 9.5pt;
      margin: 0 0 6pt 0;
    }
    .recipe-meta {
      font-family: system-ui, sans-serif;
      font-size: 8.5pt;
      color: #444;
      background: #f4f7f4;
      border: 1px solid #dfe6df;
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
    .col-ing { border-right: 1px solid #e4eae4; padding-right: 12pt; }
    .col-dir { min-width: 0; }
    h3 {
      font-family: system-ui, sans-serif;
      font-size: 10pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin: 10pt 0 6pt 0;
      color: #263e28;
      border-bottom: 1px solid #eee;
      padding-bottom: 2pt;
    }
    .group-heading { font-weight: 600; font-size: 9.5pt; margin-top: 6pt; }
    ul, ol { padding-left: 16pt; margin: 0 0 8pt 0; }
    li { margin-bottom: 4pt; }
    .step-note { color: #666; font-size: 9pt; }
    .recipe-notes {
      margin-top: 10pt;
      border-top: 1px dashed #ddd;
      padding-top: 6pt;
      font-size: 9.5pt;
      color: #444;
    }
    .recipe-nutrition-ref {
      margin-top: 10pt;
      padding: 6pt 10pt;
      background: #fbf5f1;
      border: 1px solid #e7cab9;
      border-radius: 3pt;
      font-family: system-ui, sans-serif;
      font-size: 8.8pt;
      color: #7c3818;
    }
    .recipe-nutrition-ref a { color: #b4501f; font-weight: 700; text-decoration: underline; }
    .appendix { border-top: 2pt solid #ca6531; padding-top: 16pt; margin-top: 24pt; page-break-before: always; break-before: page; }
    .appendix-list { display: flex; flex-direction: column; gap: 10pt; }
    .appendix-card { background: #f8faf8; border: 1px solid #d7e0d7; border-radius: 4pt; padding: 10pt 12pt; }
    .appendix-card-header { display: flex; justify-content: space-between; align-items: baseline; gap: 8pt; margin-bottom: 2pt; color: #1c3320; font-size: 10.5pt; }
    .appendix-back { font-family: system-ui, sans-serif; font-size: 8.5pt; font-weight: 700; color: #b4501f; text-decoration: underline; }
    .appendix-card-sub { font-size: 8.5pt; color: #666; font-style: italic; margin-bottom: 8pt; }
    .appendix-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4pt 16pt; font-family: system-ui, sans-serif; font-size: 9pt; }
    .page-break { page-break-after: always; break-after: page; }
    .avoid-break { page-break-inside: avoid; break-inside: avoid; }
    .print-toolbar {
      position: sticky;
      top: 0;
      left: 0;
      right: 0;
      background: #1c3320;
      color: #ffffff;
      padding: 10px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 99999;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .print-toolbar-brand { font-size: 14px; font-weight: 500; }
    .print-toolbar-actions { display: flex; gap: 8px; align-items: center; }
    .print-toolbar .btn-print,
    .print-toolbar .btn-pdf,
    .print-toolbar .btn-close {
      cursor: pointer;
      user-select: none;
      border: 1px solid rgba(255, 255, 255, 0.25);
      border-radius: 6px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .print-toolbar .btn-print { background: #ca6531; color: #ffffff; }
    .print-toolbar .btn-pdf { background: #2e593b; color: #ffffff; }
    .print-toolbar .btn-close { background: rgba(255, 255, 255, 0.15); color: #ffffff; }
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

/** Generates a Markdown cookbook document including linked TOC and Nutrition Appendix. */
export function generateCookbookMarkdown(
  recipes: Recipe[],
  options: CookbookOptions,
  userIngredients: DictionaryIngredient[] = []
): string {
  const layout = buildCookbookDocumentLayout(recipes, options, userIngredients);
  const showRatings = Boolean(options.includeRatings);
  const lines: string[] = [];
  lines.push(`# ${options.title}`);
  if (options.subtitle) lines.push(`*${options.subtitle}*`);
  if (options.author) lines.push(`Curated by: ${options.author}`);
  lines.push("");

  const appendixRecipes = options.includeNutrition
    ? recipes.filter((r) => Boolean(layout.resolvedNutrition[r.id]))
    : [];

  if (options.includeToc) {
    lines.push("## Table of Contents");
    recipes.forEach((r, idx) => {
      const slug = r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const page = layout.recipeStartPage[r.id] || idx + 1;
      const ratingNote = showRatings && r.rating > 0 ? ` (${renderRatingStarsText(r.rating)})` : "";
      lines.push(`${idx + 1}. [${r.title}](#${slug})${ratingNote} (p. ${page})`);
    });
    if (appendixRecipes.length > 0 && layout.appendixStartPage) {
      lines.push(`- [Appendix A: Nutrition Facts](#appendix-a-nutrition-facts) (p. ${layout.appendixStartPage})`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  recipes.forEach((r) => {
    lines.push(`## ${r.title}`);
    if (r.description) lines.push(`*${r.description}*`);
    const meta: string[] = [];
    if (r.servings) meta.push(`Servings: ${r.servings}`);
    if (r.prepMinutes) meta.push(`Prep: ${r.prepMinutes}m`);
    if (r.cookMinutes) meta.push(`Cook: ${r.cookMinutes}m`);
    if (showRatings && r.rating > 0) meta.push(`Rating: ${renderRatingStarsText(r.rating)}`);
    if (meta.length > 0) lines.push(`**${meta.join(" | ")}**`);
    lines.push("");

    lines.push("### Ingredients");
    r.ingredientGroups.forEach((g) => {
      if (g.heading) lines.push(`#### ${g.heading}`);
      g.items.forEach((i) => lines.push(`- ${i.raw}`));
    });
    lines.push("");

    lines.push("### Directions");
    r.directionGroups.forEach((g) => {
      if (g.heading) lines.push(`#### ${g.heading}`);
      g.steps.forEach((s, sIdx) => {
        lines.push(`${sIdx + 1}. ${s.text}${s.note ? ` *(${s.note})*` : ""}`);
      });
    });
    lines.push("");

    if (options.includeNotes && r.notes) {
      lines.push(`**Notes:** ${r.notes}`);
      lines.push("");
    }
    if (options.includeNutrition && layout.resolvedNutrition[r.id]) {
      const appSlug = makeAnchorId("nutrition", r.title, 0);
      lines.push(`**Nutrition Facts:** [See Appendix A (p. ${layout.nutritionAppendixPage[r.id]})](#${appSlug})`);
      lines.push("");
    }
    lines.push("---");
    lines.push("");
  });

  if (appendixRecipes.length > 0) {
    lines.push("## Appendix A: Nutrition Facts");
    lines.push("");
    recipes.forEach((r, idx) => {
      const nut = layout.resolvedNutrition[r.id];
      if (!nut) return;
      const slug = r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const recPage = layout.recipeStartPage[r.id] || idx + 1;
      lines.push(`### ${idx + 1}. ${r.title} ([Recipe p. ${recPage}](#${slug}))`);
      lines.push(`*${nut.isEstimated ? `Estimated per serving (USDA, ${nut.servings} servings)` : `Nutrition label (${nut.servings} servings)`}*`);
      nut.entries.forEach((e) => lines.push(`- **${e.label}:** ${e.value}`));
      lines.push("");
    });
  }

  return lines.join("\n");
}

/** Generates a plain-text cookbook representation with TOC page numbers and Nutrition Appendix. */
export function generateCookbookText(
  recipes: Recipe[],
  options: CookbookOptions,
  userIngredients: DictionaryIngredient[] = []
): string {
  const layout = buildCookbookDocumentLayout(recipes, options, userIngredients);
  const showRatings = Boolean(options.includeRatings);
  const lines: string[] = [];
  lines.push(options.title.toUpperCase());
  if (options.subtitle) lines.push(options.subtitle);
  if (options.author) lines.push(`Curated by: ${options.author}`);
  lines.push("=".repeat(60));
  lines.push("");

  const appendixRecipes = options.includeNutrition
    ? recipes.filter((r) => Boolean(layout.resolvedNutrition[r.id]))
    : [];

  if (options.includeToc) {
    lines.push("TABLE OF CONTENTS");
    lines.push("-".repeat(40));
    recipes.forEach((r, idx) => {
      const page = layout.recipeStartPage[r.id] || idx + 1;
      const ratingNote = showRatings && r.rating > 0 ? ` [${r.rating}/5]` : "";
      lines.push(`${String(idx + 1).padStart(2, " ")}. ${r.title}${ratingNote} (p. ${page})`);
    });
    if (appendixRecipes.length > 0 && layout.appendixStartPage) {
      lines.push(` A. Appendix A: Nutrition Facts (p. ${layout.appendixStartPage})`);
    }
    lines.push("");
    lines.push("=".repeat(60));
    lines.push("");
  }

  recipes.forEach((r, idx) => {
    lines.push(`RECIPE ${idx + 1}: ${r.title.toUpperCase()}`);
    if (r.description) lines.push(r.description);
    const meta = [
      `Yield: ${r.servings} servings`,
      `Prep: ${r.prepMinutes || 0}m`,
      `Cook: ${r.cookMinutes || 0}m`
    ];
    if (showRatings && r.rating > 0) meta.push(`Rating: ${r.rating}/5`);
    lines.push(meta.join(" | "));
    lines.push("-".repeat(40));
    lines.push("INGREDIENTS:");
    r.ingredientGroups.forEach((g) => {
      if (g.heading) lines.push(`  [${g.heading}]`);
      g.items.forEach((i) => lines.push(`  - ${i.raw}`));
    });
    lines.push("");
    lines.push("DIRECTIONS:");
    r.directionGroups.forEach((g) => {
      if (g.heading) lines.push(`  [${g.heading}]`);
      g.steps.forEach((s, sIdx) => {
        lines.push(`  ${sIdx + 1}. ${s.text}`);
      });
    });
    if (options.includeNotes && r.notes) {
      lines.push("");
      lines.push(`NOTES: ${r.notes}`);
    }
    if (options.includeNutrition && layout.resolvedNutrition[r.id]) {
      lines.push(`NUTRITION FACTS: See Appendix A (p. ${layout.nutritionAppendixPage[r.id]})`);
    }
    lines.push("");
    lines.push("=".repeat(60));
    lines.push("");
  });

  if (appendixRecipes.length > 0) {
    lines.push("APPENDIX A: NUTRITION FACTS");
    lines.push("-".repeat(40));
    recipes.forEach((r, idx) => {
      const nut = layout.resolvedNutrition[r.id];
      if (!nut) return;
      const recPage = layout.recipeStartPage[r.id] || idx + 1;
      lines.push(`${idx + 1}. ${r.title} (Recipe: p. ${recPage})`);
      lines.push(`  [${nut.isEstimated ? `Estimated per serving (USDA, ${nut.servings} servings)` : `Nutrition label (${nut.servings} servings)`}]`);
      nut.entries.forEach((e) => lines.push(`  - ${e.label}: ${e.value}`));
      lines.push("");
    });
  }

  return lines.join("\n");
}

export interface PrintDocumentResult {
  ok: boolean;
  method: "android" | "iframe";
  error?: string;
}

interface NativePrintBridge {
  printHtmlDocument?: (options: { title: string; html: string }) => Promise<{ ok: boolean; error?: string }>;
}

/** Prints standalone HTML via Android PrintManager or hidden iframe without popup blockers. */
export async function printHtmlDocument(title: string, html: string): Promise<PrintDocumentResult> {
  const win = typeof window !== "undefined"
    ? (window as unknown as { nativeApi?: NativePrintBridge })
    : null;

  if (win?.nativeApi?.printHtmlDocument) {
    try {
      const res = await win.nativeApi.printHtmlDocument({ title, html });
      return {
        ok: Boolean(res.ok),
        method: "android",
        error: res.error
      };
    } catch (err: unknown) {
      return {
        ok: false,
        method: "android",
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }

  if (typeof document === "undefined") {
    return { ok: false, method: "iframe", error: "Document unavailable for printing" };
  }

  return await new Promise<PrintDocumentResult>((resolve): void => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.setAttribute("aria-hidden", "true");

    let settled = false;
    const cleanup = (): void => {
      setTimeout((): void => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1000);
    };

    const finish = (result: PrintDocumentResult): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    iframe.onload = (): void => {
      try {
        const frameWin = iframe.contentWindow;
        if (frameWin) {
          frameWin.focus();
          frameWin.print();
          finish({ ok: true, method: "iframe" });
        } else {
          window.print();
          finish({ ok: true, method: "iframe" });
        }
      } catch (err: unknown) {
        finish({
          ok: false,
          method: "iframe",
          error: err instanceof Error ? err.message : String(err)
        });
      }
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    setTimeout((): void => {
      finish({ ok: true, method: "iframe" });
    }, 1500);
  });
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
