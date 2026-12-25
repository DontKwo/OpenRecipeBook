import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { getRecipePortions } from "../recipe/portions";
import { getNutritionStatus, resolveRecipeNutrition, type ResolvedRecipeNutrition } from "./cookbookNutrition";
import { measurePdfText, sanitizePdfText } from "./pdfFonts";
import { getPdfFontSize } from "./pdfLayoutTypes";
import type {
  CookbookDocumentLayout, CookbookLayoutOptions, EmbeddedPdfImage, LayoutPageData,
  PdfDrawOp, PdfDrawText, PdfFontKey, PdfFontSection
} from "./pdfLayoutTypes";

export type * from "./pdfLayoutTypes";
export { sanitizePdfText };

export const PDF_PAGE_WIDTH = 612;
export const PDF_PAGE_HEIGHT = 792;
const LEFT = 48;
const RIGHT = PDF_PAGE_WIDTH - LEFT;
const WIDTH = RIGHT - LEFT;
const TOP = 724;
const BOTTOM = 58;
const INK = "0.13 0.17 0.15";
const GREEN = "0.13 0.27 0.21";
const MUTED = "0.34 0.39 0.36";
const RULE = "0.80 0.85 0.81";
const PALE = "0.94 0.96 0.94";
const PAPER_TINT = "0.97 0.98 0.97";

export function wrapPdfText(text: string, width: number, size: number, font: PdfFontKey): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [];
  const lines: string[] = [];
  let line = "";
  for (let word of clean.split(" ")) {
    const candidate = line ? line + " " + word : word;
    if (measurePdfText(candidate, size, font) <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    while (measurePdfText(word, size, font) > width && word.length > 1) {
      let end = 1;
      while (end < word.length && measurePdfText(word.slice(0, end + 1), size, font) <= width) end += 1;
      lines.push(word.slice(0, end));
      word = word.slice(end);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

function fitLine(text: string, width: number, size: number, font: PdfFontKey): string {
  let line = sanitizePdfText(text);
  if (measurePdfText(line, size, font) <= width) return line;
  while (line && measurePdfText(line + "\u2026", size, font) > width) line = line.slice(0, -1);
  return line.trimEnd() + "\u2026";
}

interface Cursor {
  page: number;
  y: number;
}

interface Targets {
  recipes: Map<string, Cursor>;
  nutrition: Map<string, Cursor>;
  appendix?: Cursor;
}

class Paper {
  readonly pages: LayoutPageData[] = [];
  readonly start = this.newPage(1);

  newPage(page: number): Cursor {
    while (this.pages.length < page) {
      this.pages.push({ pageNumber: this.pages.length + 1, ops: [], links: [] });
    }
    return { page, y: TOP };
  }

  room(cursor: Cursor, height: number): Cursor {
    return cursor.y - height < BOTTOM ? this.newPage(cursor.page + 1) : cursor;
  }

  draw(cursor: Cursor, op: PdfDrawOp): void {
    this.pages[cursor.page - 1].ops.push(op);
  }

  text(cursor: Cursor, text: string, x: number, size: number, font: PdfFontKey, rgb: string = INK, align?: PdfDrawText["align"]): void {
    this.draw(cursor, { kind: "text", x, y: cursor.y, text, size, font, rgb, align });
  }

  rule(cursor: Cursor, x: number = LEFT, width: number = WIDTH, rgb: string = RULE): void {
    this.draw(cursor, { kind: "line", x1: x, x2: x + width, y1: cursor.y, y2: cursor.y, strokeRgb: rgb, lineWidth: 0.8 });
  }

  flow(cursor: Cursor, text: string, x: number, width: number, size: number, font: PdfFontKey, rgb: string = INK, marker?: string): Cursor {
    const leading = size * 1.34;
    for (const [index, line] of wrapPdfText(text, width, size, font).entries()) {
      cursor = this.room(cursor, leading);
      if (index === 0 && marker) this.text(cursor, marker, x - 6, Math.min(size, 12), "F4", GREEN, "right");
      this.text(cursor, line, x, size, font, rgb);
      cursor = { page: cursor.page, y: cursor.y - leading };
    }
    return cursor;
  }

  link(cursor: Cursor, target: Cursor | undefined, x: number, width: number, height: number, label: string, anchor: string): void {
    if (!target) return;
    this.pages[cursor.page - 1].links.push({
      sourcePage: cursor.page, targetPage: target.page, targetY: Math.min(PDF_PAGE_HEIGHT, target.y + 40),
      targetAnchor: anchor, x, y: cursor.y - 4, width, height, label
    });
  }
}

function below(cursor: Cursor, distance: number): Cursor {
  return { ...cursor, y: cursor.y - distance };
}

function later(left: Cursor, right: Cursor): Cursor {
  if (left.page === right.page) return left.y < right.y ? left : right;
  return left.page > right.page ? left : right;
}

function section(paper: Paper, cursor: Cursor, label: string, x: number, width: number, size: number): Cursor {
  cursor = paper.room(cursor, size * 3 + 14);
  paper.text(cursor, label, x, size, "F4", GREEN);
  paper.rule(below(cursor, 6), x, width);
  return below(cursor, size + 14);
}

function ingredients(paper: Paper, cursor: Cursor, recipe: Recipe, x: number, width: number, size: number): Cursor {
  cursor = section(paper, cursor, "Ingredients", x, width, size);
  for (const group of recipe.ingredientGroups) {
    if (group.heading) {
      cursor = paper.room(cursor, size * 3);
      cursor = paper.flow(cursor, group.heading, x, width, size, "F2");
    }
    for (const item of group.items) {
      cursor = below(paper.flow(cursor, item.raw, x + 14, width - 14, size, "F1", INK, "\u2022"), 3);
    }
    cursor = below(cursor, 4);
  }
  return cursor;
}

function directions(paper: Paper, cursor: Cursor, recipe: Recipe, x: number, width: number, size: number): Cursor {
  cursor = section(paper, cursor, "Directions", x, width, size);
  for (const group of recipe.directionGroups) {
    if (group.heading) {
      cursor = paper.room(cursor, size * 3);
      cursor = paper.flow(cursor, group.heading, x, width, size, "F2");
    }
    for (const [index, step] of group.steps.entries()) {
      const indent = 12 + String(index + 1).length * 7;
      cursor = paper.flow(cursor, step.text, x + indent, width - indent, size, "F1", INK, String(index + 1) + ".");
      if (step.note) cursor = paper.flow(cursor, step.note, x + indent, width - indent, size, "F3", MUTED);
      cursor = below(cursor, 6);
    }
  }
  return cursor;
}

function cover(paper: Paper, options: CookbookLayoutOptions, size: number): void {
  const cursor = paper.start;
  const center = PDF_PAGE_WIDTH / 2;
  paper.draw(cursor, { kind: "rect", x: 29, y: 29, width: 554, height: 734, fillRgb: PALE });
  paper.draw(cursor, { kind: "rect", x: 44, y: 44, width: 524, height: 704, strokeRgb: RULE, lineWidth: 1 });
  let line = { ...cursor, y: 576 };
  paper.rule(line, center - 30, 60, GREEN);
  line = below(line, 56);
  const titleLines = wrapPdfText(options.title, WIDTH - 64, size, "F2");
  for (const [index, text] of titleLines.slice(0, 5).entries()) {
    paper.text(line, index === 4 && titleLines.length > 5 ? fitLine(text + " \u2026", WIDTH - 64, size, "F2") : text, center, size, "F2", GREEN, "center");
    line = below(line, size * 1.13);
  }
  line = below(line, 9);
  const subtitle = wrapPdfText(options.subtitle, WIDTH - 100, 15, "F3");
  for (const [index, text] of subtitle.slice(0, 4).entries()) {
    paper.text(line, index === 3 && subtitle.length > 4 ? fitLine(text + " \u2026", WIDTH - 100, 15, "F3") : text, center, 15, "F3", MUTED, "center");
    line = below(line, 22);
  }
  if (options.author) paper.text(below(line, 17), fitLine(options.author, WIDTH - 100, 12, "F4"), center, 12, "F4", GREEN, "center");
}

function tocRow(paper: Paper, cursor: Cursor, label: string, size: number, target: Cursor | undefined, anchor: string): Cursor {
  cursor = paper.room(cursor, size + 18);
  const leading = size * 1.3;
  const lines = wrapPdfText(label, WIDTH - 68, size, "F1");
  const rowHeight = Math.min(lines.length, 3) * leading + 9;
  cursor = paper.room(cursor, rowHeight);
  paper.text(cursor, target ? String(target.page) : "", RIGHT, size, "F4", GREEN, "right");
  paper.link(cursor, target, LEFT, WIDTH, size + 5, label, anchor);
  for (const [index, line] of lines.slice(0, 3).entries()) {
    paper.text(cursor, index === 2 && lines.length > 3 ? fitLine(line + " \u2026", WIDTH - 68, size, "F1") : line, LEFT, size, "F1");
    cursor = below(cursor, leading);
  }
  paper.rule(below(cursor, 2));
  return below(cursor, 9);
}

function drawServings(paper: Paper, cursor: Cursor, recipe: Recipe, width: number, size: number): Cursor {
  const { yieldLabel, servingSize } = getRecipePortions(recipe);
  const columns = [
    { label: "Makes", value: yieldLabel, width: width * 0.34 },
    { label: "Serving size", value: servingSize, width: width * 0.66 }
  ];
  const lines = columns.map((column): string[] => wrapPdfText(column.value, column.width - 22, size, "F4"));
  const height = size * (Math.max(...lines.map((line): number => line.length)) * 1.34 + 1.35) + 14;
  if (height > TOP - BOTTOM) {
    cursor = paper.flow(cursor, "Makes " + yieldLabel, LEFT, width, size, "F4");
    return paper.flow(cursor, "Serving size: " + servingSize, LEFT, width, size, "F5");
  }
  cursor = paper.room(cursor, height);
  paper.draw(cursor, { kind: "rect", x: LEFT, y: cursor.y - height + size * 0.75 + 7, width, height, fillRgb: PALE });
  let x = LEFT + 11;
  for (const [index, column] of columns.entries()) {
    paper.text(cursor, column.label, x, size, "F5", MUTED);
    for (const [row, line] of lines[index].entries()) paper.text(below(cursor, size * (1.35 + row * 1.34)), line, x, size, "F4", GREEN);
    x += column.width;
  }
  return below(cursor, height + 3);
}

interface NutritionRow {
  labels: string[][];
  values: string[][];
  labelLines: number;
  height: number;
}

interface NutritionTable {
  intro: string;
  status: string;
  rows: NutritionRow[];
  columnWidth: number;
  assumptions: string;
  footnoteSize: number;
  height: number;
}

function measureNutrition(nutrition: ResolvedRecipeNutrition, size: number): NutritionTable {
  const count = size > 14 ? 3 : 4;
  const cell = WIDTH / count;
  const status = getNutritionStatus(nutrition);
  const intro = "Serving size: " + nutrition.servingSize + "  /  " + nutrition.servings + (nutrition.servings === 1 ? " serving" : " servings");
  const rows: NutritionRow[] = [];
  const leading = size * 1.34;
  for (let i = 0; i < nutrition.entries.length; i += count) {
    const entries = nutrition.entries.slice(i, i + count);
    const labels = entries.map(({ label }): string[] => wrapPdfText(label, cell - 20, size, "F5"));
    const values = entries.map(({ value }): string[] => wrapPdfText(value, cell - 20, size, "F4"));
    const labelLines = Math.max(...labels.map((lines): number => lines.length));
    const valueLines = Math.max(...values.map((lines): number => lines.length));
    rows.push({ labels, values, labelLines, height: (labelLines + valueLines) * leading + 7 });
  }
  const introHeight = (wrapPdfText(intro, WIDTH, size, "F4").length + wrapPdfText(status, WIDTH, size, "F5").length) * leading + 6;
  const assumptions = nutrition.assumptions || "";
  const footnoteSize = Math.max(8, size - 1);
  const footnoteLines = wrapPdfText(assumptions, WIDTH, footnoteSize, "F3").length;
  const footnoteLeading = footnoteSize * 1.34;
  const footnoteGap = footnoteLines ? 5 : 0;
  const footnoteHeight = footnoteLines * footnoteLeading + footnoteGap;
  const height = introHeight + rows.reduce((sum, row): number => sum + row.height, 0) + footnoteHeight;
  return { intro, status, rows, columnWidth: cell, assumptions, footnoteSize, height };
}

function fitNutrition(paper: Paper, cursor: Cursor, table: NutritionTable, headingHeight: number, size: number): Cursor {
  const height = headingHeight + table.height;
  const openingHeight = size * 4 + 16;
  const required = height <= TOP - BOTTOM ? height : headingHeight + openingHeight;
  return paper.room(cursor, required);
}

function drawNutrition(paper: Paper, cursor: Cursor, table: NutritionTable, size: number): Cursor {
  const leading = size * 1.34;
  cursor = paper.flow(cursor, table.intro, LEFT, WIDTH, size, "F4");
  cursor = below(paper.flow(cursor, table.status, LEFT, WIDTH, size, "F5", MUTED), 6);
  for (const row of table.rows) {
    if (row.height > TOP - BOTTOM) {
      for (const [column, label] of row.labels.entries()) {
        cursor = paper.flow(cursor, label.join(" ") + ": " + row.values[column].join(" "), LEFT, WIDTH, size, "F5");
      }
      continue;
    }
    cursor = paper.room(cursor, row.height);
    const edge = { ...cursor, y: cursor.y + size + 3 };
    paper.draw(cursor, { kind: "rect", x: LEFT, y: edge.y - row.height, width: WIDTH, height: row.height, fillRgb: PAPER_TINT });
    paper.rule(edge);
    for (const [column, labels] of row.labels.entries()) {
      const x = LEFT + column * table.columnWidth + 10;
      for (const [index, line] of labels.entries()) paper.text(below(cursor, index * leading), line, x, size, "F5", MUTED);
      for (const [index, line] of row.values[column].entries()) {
        paper.text(below(cursor, (index + row.labelLines) * leading), line, x, size, "F4", GREEN);
      }
    }
    cursor = below(cursor, row.height);
  }
  return table.assumptions ? paper.flow(below(cursor, 5), table.assumptions, LEFT, WIDTH, table.footnoteSize, "F3", MUTED) : cursor;
}

function layoutPass(
  recipes: Recipe[], options: CookbookLayoutOptions, nutrition: Record<string, ResolvedRecipeNutrition>,
  images: Record<string, EmbeddedPdfImage>, destinations?: Targets
): { paper: Paper; targets: Targets } {
  const paper = new Paper();
  const targets: Targets = { recipes: new Map(), nutrition: new Map() };
  const continuationTitles = new Map<number, string>();
  const size = (sectionId: PdfFontSection): number => getPdfFontSize(sectionId, options.fontSize, options.sectionFontSizes);
  const inlineNutrition = options.nutritionPlacement !== "appendix";
  const appendixRecipes = inlineNutrition ? [] : recipes.filter(({ id }): boolean => Boolean(nutrition[id]));
  let cursor = paper.start;
  if (options.includeCover) {
    cover(paper, options, size("cover"));
    if (recipes.length) cursor = paper.newPage(cursor.page + 1);
  }
  if (options.includeToc && recipes.length) {
    const tocSize = size("contents");
    paper.text(cursor, "Contents", LEFT, tocSize + 12, "F2", GREEN);
    cursor = below(cursor, 32);
    for (const [index, recipe] of recipes.entries()) {
      const rating = options.includeRatings && recipe.rating ? "  (" + recipe.rating + "/5)" : "";
      cursor = tocRow(paper, cursor, (index + 1) + ". " + recipe.title + rating, tocSize, destinations?.recipes.get(recipe.id), "recipe-" + recipe.id);
    }
    if (appendixRecipes.length) cursor = tocRow(paper, cursor, "Nutrition appendix", tocSize, destinations?.appendix, "appendix-nutrition");
    cursor = paper.newPage(cursor.page + 1);
  }

  for (const [index, recipe] of recipes.entries()) {
    const titleSize = size("title");
    const image = options.includePhotos ? images[recipe.id] : undefined;
    const sidePhoto = Boolean(image && image.width < image.height * 2);
    if (index > 0) {
      const openingSpace = image ? 260 : 110;
      if (options.pageBreakAfterRecipe || cursor.y - (titleSize + openingSpace) < BOTTOM) {
        cursor = paper.newPage(cursor.page + 1);
      } else {
        paper.rule(below(cursor, 4));
        cursor = below(cursor, titleSize + 16);
      }
    }
    targets.recipes.set(recipe.id, cursor);
    const firstRecipePage = cursor.page;
    const rated = options.includeRatings && recipe.rating > 0;
    let photoEnd = cursor;
    let detailWidth = WIDTH;
    if (image && sidePhoto) {
      const scale = Math.min(208 / image.width, 154 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      const photoTop = { ...cursor, y: cursor.y + titleSize * 0.64 };
      paper.draw(cursor, { kind: "image", recipeId: recipe.id, x: RIGHT - width, y: photoTop.y - height, width, height });
      photoEnd = below(photoTop, height + 15);
      detailWidth = WIDTH - width - 28;
    }
    if (rated && !sidePhoto) {
      paper.draw(cursor, { kind: "stars", x: RIGHT - 67, y: cursor.y + 3, rating: recipe.rating, size: 11 });
    }
    cursor = paper.flow(cursor, recipe.title, LEFT, detailWidth - (rated && !sidePhoto ? 80 : 0), titleSize, "F2", GREEN);
    const detailsSize = size("details");
    if (recipe.description) cursor = below(paper.flow(cursor, recipe.description, LEFT, detailWidth, detailsSize, "F3", MUTED), 6);
    const meta = [
      recipe.prepMinutes ? "Prep " + recipe.prepMinutes + " min" : "",
      recipe.cookMinutes ? "Cook " + recipe.cookMinutes + " min" : "",
      recipe.totalMinutes && recipe.totalMinutes > (recipe.prepMinutes || 0) + (recipe.cookMinutes || 0)
        ? "Total " + recipe.totalMinutes + " min" : ""
    ].filter(Boolean).join("     ");
    cursor = drawServings(paper, below(cursor, 3), recipe, detailWidth, detailsSize);
    if (meta) cursor = below(paper.flow(cursor, meta, LEFT, detailWidth, detailsSize, "F5", MUTED), 3);
    if (rated && sidePhoto) {
      cursor = paper.room(cursor, detailsSize + 8);
      paper.draw(cursor, { kind: "stars", x: LEFT, y: cursor.y + 3, rating: recipe.rating, size: 11 });
      cursor = below(cursor, detailsSize + 8);
    }

    if (image && !sidePhoto) {
      const scale = Math.min(WIDTH / image.width, 194 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      cursor = paper.room(cursor, height + Math.max(size("ingredients"), size("directions")) * 3 + 32);
      paper.draw(cursor, { kind: "image", recipeId: recipe.id, x: LEFT + (WIDTH - width) / 2, y: cursor.y - height, width, height });
      cursor = below(cursor, height + 25);
    } else {
      cursor = later(below(cursor, 7), photoEnd);
    }

    const hasIngredients = recipe.ingredientGroups.some(({ items }): boolean => items.length > 0);
    const hasDirections = recipe.directionGroups.some(({ steps }): boolean => steps.length > 0);
    if (options.twoColumnLayout && hasIngredients && hasDirections) {
      const leftWidth = 186;
      const gap = 26;
      cursor = paper.room(cursor, Math.max(size("ingredients"), size("directions")) * 3 + 14);
      const left = ingredients(paper, cursor, recipe, LEFT, leftWidth, size("ingredients"));
      const right = directions(paper, cursor, recipe, LEFT + leftWidth + gap, WIDTH - leftWidth - gap, size("directions"));
      cursor = later(left, right);
    } else {
      if (hasIngredients) cursor = below(ingredients(paper, cursor, recipe, LEFT, WIDTH, size("ingredients")), 9);
      if (hasDirections) cursor = directions(paper, cursor, recipe, LEFT, WIDTH, size("directions"));
    }

    if (options.includeNotes && recipe.notes?.trim()) {
      cursor = section(paper, below(cursor, 7), "Cook's notes", LEFT, WIDTH, size("notes"));
      cursor = paper.flow(cursor, recipe.notes, LEFT, WIDTH, size("notes"), "F3");
    }
    if (options.includeNutrition && inlineNutrition) {
      const nutritionSize = size("nutrition");
      cursor = below(cursor, 12);
      const table = nutrition[recipe.id] ? measureNutrition(nutrition[recipe.id], nutritionSize) : null;
      if (table) cursor = fitNutrition(paper, cursor, table, nutritionSize + 14, nutritionSize);
      cursor = section(paper, cursor, "Nutrition", LEFT, WIDTH, nutritionSize);
      cursor = table
        ? drawNutrition(paper, cursor, table, nutritionSize)
        : paper.flow(cursor, "Nutrition information unavailable for this recipe.", LEFT, WIDTH, nutritionSize, "F3", MUTED);
    } else if (options.includeNutrition && appendixRecipes.length && nutrition[recipe.id]) {
      const target = destinations?.nutrition.get(recipe.id);
      const linkSize = size("nutrition");
      cursor = paper.room(below(cursor, 8), linkSize * 2);
      paper.text(cursor, "Nutrition appendix" + (target ? "  /  Page " + target.page : ""), LEFT, linkSize, "F4", GREEN);
      paper.link(cursor, target, LEFT, WIDTH, linkSize + 5, "Nutrition for " + recipe.title, "appendix-nutrition-" + recipe.id);
      cursor = below(cursor, linkSize + 8);
    }
    for (let page = firstRecipePage + 1; page <= cursor.page; page += 1) {
      continuationTitles.set(page, recipe.title);
    }
  }

  if (appendixRecipes.length) {
    const nutritionSize = size("nutrition");
    cursor = paper.newPage(cursor.page + 1);
    targets.appendix = cursor;
    paper.text(cursor, "Nutrition appendix", LEFT, nutritionSize + 12, "F2", GREEN);
    cursor = below(cursor, 36);
    for (const recipe of appendixRecipes) {
      const back = destinations?.recipes.get(recipe.id);
      const table = measureNutrition(nutrition[recipe.id], nutritionSize);
      const headingSize = nutritionSize + 2;
      const headingWidth = WIDTH - 100;
      const headingHeight = wrapPdfText(recipe.title, headingWidth, headingSize, "F2").length * headingSize * 1.34;
      cursor = fitNutrition(paper, cursor, table, headingHeight, nutritionSize);
      targets.nutrition.set(recipe.id, cursor);
      cursor = paper.flow(cursor, recipe.title, LEFT, headingWidth, headingSize, "F2", GREEN);
      if (back) {
        const heading = targets.nutrition.get(recipe.id)!;
        paper.text(heading, "Recipe / " + back.page, RIGHT, nutritionSize, "F4", GREEN, "right");
        paper.link(heading, back, RIGHT - 94, 94, nutritionSize + 5, "Back to " + recipe.title, "recipe-" + recipe.id);
      }
      cursor = below(drawNutrition(paper, cursor, table, nutritionSize), 16);
    }
  }

  for (const page of paper.pages) {
    if (page.pageNumber === 1 && options.includeCover) continue;
    const header = { page: page.pageNumber, y: 759 };
    if (recipes.length !== 1 || options.title !== recipes[0].title || page.pageNumber !== 1) {
      const continuedRecipe = continuationTitles.get(page.pageNumber);
      const label = continuedRecipe ? continuedRecipe + " (continued)" : options.title;
      paper.text(header, fitLine(label, WIDTH, 9, "F5"), LEFT, 9, "F5", MUTED);
      paper.rule(below(header, 9));
    }
    paper.rule({ ...header, y: 43 });
    paper.text({ ...header, y: 29 }, String(page.pageNumber), RIGHT, 9, "F4", GREEN, "right");
  }
  return { paper, targets };
}

export function buildCookbookDocumentLayout(
  recipes: Recipe[], options: CookbookLayoutOptions, userIngredients: DictionaryIngredient[] = [],
  embeddedImages: Record<string, EmbeddedPdfImage> = {}
): CookbookDocumentLayout {
  const nutrition: Record<string, ResolvedRecipeNutrition> = Object.create(null);
  if (options.includeNutrition) {
    for (const recipe of recipes) {
      const resolved = resolveRecipeNutrition(recipe, userIngredients);
      if (resolved) nutrition[recipe.id] = resolved;
    }
  }
  const first = layoutPass(recipes, options, nutrition, embeddedImages);
  const { paper, targets } = layoutPass(recipes, options, nutrition, embeddedImages, first.targets);
  const pageNumbers = (entries: Map<string, Cursor>): Record<string, number> =>
    Object.fromEntries(Array.from(entries, ([id, { page }]): [string, number] => [id, page]));
  return {
    pageWidth: PDF_PAGE_WIDTH, pageHeight: PDF_PAGE_HEIGHT, pages: paper.pages,
    recipeStartPage: pageNumbers(targets.recipes), nutritionAppendixPage: pageNumbers(targets.nutrition),
    appendixStartPage: targets.appendix?.page ?? null, resolvedNutrition: nutrition
  };
}
