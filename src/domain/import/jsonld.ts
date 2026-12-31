import type { Recipe, IngredientGroup } from "../recipe/types";
import { normalizeRecipe } from "../recipe/normalize";
import { parseRecipeKeeperHtml } from "./recipeKeeper";
import {
  collectNodeIdMap,
  extractAuthorName,
  extractImageUrls,
  extractNutritionRecord,
  extractStringList,
  isRecipeTypeValue,
  normalizeImageUrl,
  parseAggregateRating,
  parseDirectionGroupsFromJsonLd,
  parseIsoDuration,
  parseYieldValue,
  stripInlineHtml,
  unescapeHtmlEntities
} from "./jsonldHelpers";

export { unescapeHtmlEntities, parseIsoDuration };

/** Parses schema.org Recipe objects from arbitrary JSON-LD payloads or @graph graphs. */
export function parseSchemaRecipeJsonLd(jsonData: unknown, baseUrl?: string): Recipe[] {
  const recipes: Recipe[] = [];
  const visited = new Set<unknown>();
  const emittedIds = new Set<string>();
  const idMap = collectNodeIdMap(jsonData);

  const extractNode = (node: unknown): void => {
    if (!node || typeof node !== "object" || visited.has(node)) return;
    visited.add(node);

    if (Array.isArray(node)) {
      for (const item of node) {
        extractNode(item);
      }
      return;
    }

    const rawObj = node as Record<string, unknown>;
    const rawId = typeof rawObj["@id"] === "string" ? rawObj["@id"].trim() : "";
    const obj = rawId && idMap.has(rawId) ? { ...idMap.get(rawId)!, ...rawObj } : rawObj;
    if (isRecipeTypeValue(obj["@type"])) {
      if (rawId && emittedIds.has(rawId)) {
        return;
      }
      if (rawId) {
        emittedIds.add(rawId);
      }
      const title = stripInlineHtml(String(obj.name || "Untitled Recipe")) || "Untitled Recipe";
      const description = obj.description ? stripInlineHtml(String(obj.description)) : undefined;
      const rawPrep = obj.prepTime ? parseIsoDuration(String(obj.prepTime)) : 0;
      const rawCook = obj.cookTime ? parseIsoDuration(String(obj.cookTime)) : 0;
      const rawTotal = obj.totalTime ? parseIsoDuration(String(obj.totalTime)) : 0;
      const prepMinutes = rawPrep > 0 ? rawPrep : undefined;
      const cookMinutes = rawCook > 0 ? rawCook : undefined;
      const totalMinutes = rawTotal > 0 ? rawTotal : undefined;

      const yieldParsed = parseYieldValue(obj.recipeYield);

      const rawIngSource = obj.recipeIngredient ?? obj.ingredients;
      const rawIngredients: string[] = Array.isArray(rawIngSource)
        ? rawIngSource.map((item) => stripInlineHtml(String(item))).filter(Boolean)
        : typeof rawIngSource === "string"
          ? stripInlineHtml(rawIngSource).split(/\r?\n/).filter(Boolean)
          : [];

      const ingredientGroups: IngredientGroup[] = [
        {
          items: rawIngredients.map((raw: string, idx: number) => ({
            id: `ing-${idx + 1}`,
            raw: raw.trim(),
            scalable: true
          }))
        }
      ];

      const directionGroups = parseDirectionGroupsFromJsonLd(obj.recipeInstructions);
      const courses = extractStringList(obj.recipeCategory);
      const categories = extractStringList(obj.recipeCuisine);
      const tags = extractStringList(obj.keywords);
      const photoIds = extractImageUrls(obj.image, idMap, baseUrl);
      const sourceName = extractAuthorName(obj.author, obj.publisher, idMap);
      const nutrition = extractNutritionRecord(obj.nutrition);
      const rating = parseAggregateRating(obj.aggregateRating, idMap);

      const newRecipe: Recipe = {
        id: `imported-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
        title,
        description,
        sourceUrl: typeof obj.url === "string" ? obj.url : baseUrl,
        sourceName,
        servings: yieldParsed.servings,
        servingsLabel: yieldParsed.servingsLabel,
        prepMinutes,
        cookMinutes,
        totalMinutes,
        ingredientGroups,
        directionGroups,
        nutrition,
        cookLog: [],
        courses,
        categories,
        collectionIds: [],
        tags,
        rating,
        favorite: false,
        photoIds,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1
      };

      recipes.push(normalizeRecipe(newRecipe));
    }

    for (const key of ["@graph", "mainEntity", "mainEntityOfPage", "about", "hasPart"] as const) {
      if (obj[key] !== undefined) {
        extractNode(obj[key]);
      }
    }
  };

  extractNode(jsonData);
  return recipes;
}

function escapeControlCharsInsideJsonStrings(raw: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (inString && ch === "\\") {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === "\n") out += "\\n";
      else if (ch === "\r") out += "\\r";
      else if (ch === "\t") out += "\\t";
      else if (ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f) out += " ";
      else out += ch;
    } else {
      out += ch;
    }
  }
  return out;
}

function tryParseJsonLdBlock(rawContent: string): unknown | null {
  let cleaned = rawContent.trim();
  if (!cleaned) return null;
  if (cleaned.startsWith("<!--")) {
    cleaned = cleaned.slice(4).trimStart();
  }
  if (cleaned.endsWith("--!>")) {
    cleaned = cleaned.slice(0, -4).trimEnd();
  } else if (cleaned.endsWith("-->")) {
    cleaned = cleaned.slice(0, -3).trimEnd();
  }
  if (cleaned.startsWith("<![CDATA[")) {
    cleaned = cleaned.slice(9);
  }
  if (cleaned.endsWith("]]>")) {
    cleaned = cleaned.slice(0, -3);
  }
  cleaned = cleaned.trim();

  try {
    return JSON.parse(cleaned) as unknown;
  } catch {
    const sanitized = escapeControlCharsInsideJsonStrings(cleaned).replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(sanitized) as unknown;
    } catch {
      return null;
    }
  }
}

function extractMetaFallbackImage(html: string, baseUrl?: string): string[] {
  const patterns = [
    /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]*content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image(?::secure_url)?["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]*name=["']twitter:image["']/i
  ];
  for (const regex of patterns) {
    const match = regex.exec(html);
    if (match?.[1]) {
      const normalized = normalizeImageUrl(match[1], baseUrl);
      if (normalized) return [normalized];
    }
  }
  return [];
}

function hasUsableContent(recipe: Recipe): boolean {
  const ingCount = recipe.ingredientGroups.reduce((sum, g) => sum + g.items.length, 0);
  const stepCount = recipe.directionGroups.reduce((sum, g) => sum + g.steps.length, 0);
  return ingCount > 0 || stepCount > 0;
}

/** Extracts recipe records from HTML via JSON-LD, Microdata, or fallback metadata tags. */
export function extractRecipesFromHtml(html: string, baseUrl?: string): Recipe[] {
  const parsedBlocks: unknown[] = [];
  const scriptRegex = /<script\b[^>]*type\s*=\s*(?:["']?application\/ld\+json(?:[^"'>\s]*)["']?)[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null = scriptRegex.exec(html);

  while (match !== null) {
    const parsed = tryParseJsonLdBlock(match[1]);
    if (parsed !== null) {
      parsedBlocks.push(parsed);
    }
    match = scriptRegex.exec(html);
  }

  const recipes = parsedBlocks.length > 0 ? parseSchemaRecipeJsonLd(parsedBlocks, baseUrl) : [];

  if (recipes.length > 0) {
    const metaFallback = extractMetaFallbackImage(html, baseUrl);
    for (const r of recipes) {
      if ((!r.photoIds || r.photoIds.length === 0) && metaFallback.length > 0) {
        r.photoIds = [...metaFallback];
      }
    }
    return recipes;
  }

  if (/itemtype\s*=\s*["'][^"']*schema\.org\/recipe/i.test(html)) {
    const micro = parseRecipeKeeperHtml(html).filter(hasUsableContent);
    const metaFallback = extractMetaFallbackImage(html, baseUrl);
    for (const r of micro) {
      if ((!r.photoIds || r.photoIds.length === 0) && metaFallback.length > 0) {
        r.photoIds = [...metaFallback];
      }
      if (!r.sourceUrl && baseUrl) {
        r.sourceUrl = baseUrl;
      }
    }
    return micro;
  }

  return [];
}
