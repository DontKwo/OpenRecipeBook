import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { buildCookbookDocumentLayout, type CookbookLayoutOptions } from "./pdfLayout";
import { getNativeApi } from "../storage/storageBridge";

export type CookbookOptions = CookbookLayoutOptions;

export function makeAnchorId(prefix: string, id: string, index: number): string {
  const safe = id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${prefix}-${safe || index + 1}`;
}

export function renderRatingStarsText(rating: number): string {
  const count = Math.min(5, Math.max(0, Math.round(rating)));
  return `${count}/5 stars`;
}

/** Generates a Markdown cookbook document including linked TOC and Nutrition Appendix. */
export function generateCookbookMarkdown(
  recipes: Recipe[],
  options: CookbookOptions,
  userIngredients: DictionaryIngredient[] = []
): string {
  const layout = buildCookbookDocumentLayout(recipes, { ...options, nutritionPlacement: "appendix" }, userIngredients);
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
      lines.push(
        `*${nut.isEstimated ? `Estimated per serving (USDA, ${nut.servings} servings)` : `Nutrition label (${nut.servings} servings)`}*`
      );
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
  const layout = buildCookbookDocumentLayout(recipes, { ...options, nutritionPlacement: "appendix" }, userIngredients);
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
      lines.push(
        `  [${nut.isEstimated ? `Estimated per serving (USDA, ${nut.servings} servings)` : `Nutrition label (${nut.servings} servings)`}]`
      );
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

/** Prints standalone HTML via Android PrintManager or hidden iframe without popup blockers. */
export async function printHtmlDocument(title: string, html: string): Promise<PrintDocumentResult> {
  const nativeApi = getNativeApi();
  if (nativeApi?.printHtmlDocument) {
    try {
      const res = await nativeApi.printHtmlDocument({ title, html });
      return { ok: Boolean(res.ok), method: "android", error: res.error };
    } catch (err: unknown) {
      return { ok: false, method: "android", error: err instanceof Error ? err.message : String(err) };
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

    let printTimeout: ReturnType<typeof setTimeout> | undefined;
    const cleanup = (): void => {
      clearTimeout(printTimeout);
      iframe.remove();
    };
    const rejectPrint = (error: string): void => {
      cleanup();
      resolve({ ok: false, method: "iframe", error });
    };
    const loadTimeout = setTimeout((): void => rejectPrint("The print document did not finish loading."), 15000);

    iframe.onload = (): void => {
      clearTimeout(loadTimeout);
      iframe.onload = null;
      const frameWin = iframe.contentWindow;
      if (!frameWin) {
        rejectPrint("The print document could not be opened.");
        return;
      }
      try {
        frameWin.addEventListener("afterprint", cleanup, { once: true });
        frameWin.focus();
        printTimeout = setTimeout(cleanup, 60000);
        frameWin.print();
        resolve({ ok: true, method: "iframe" });
      } catch (err: unknown) {
        rejectPrint(err instanceof Error ? err.message : String(err));
      }
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}
