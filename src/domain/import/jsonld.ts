import type { Recipe, RecipeRating, IngredientGroup, DirectionGroup, Step } from "../recipe/types";
import { normalizeRecipe } from "../recipe/normalize";
import { parseRecipeKeeperHtml } from "./recipeKeeper";

const NAMED_ENTITY_MAP: Record<string, string> = {
  nbsp: " ",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  deg: "°",
  ordm: "°",
  sup2: "²",
  sup3: "³",
  ndash: "-",
  mdash: "-",
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
  hellip: "...",
  times: "x",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  agrave: "à",
  acirc: "â",
  ccedil: "ç",
  ntilde: "ñ",
  uuml: "ü",
  frac12: "1/2",
  frac14: "1/4",
  frac34: "3/4",
  frac13: "1/3",
  frac23: "2/3",
  frac15: "1/5",
  frac25: "2/5",
  frac35: "3/5",
  frac45: "4/5",
  frac16: "1/6",
  frac56: "5/6",
  frac18: "1/8",
  frac38: "3/8",
  frac58: "5/8",
  frac78: "7/8"
};

function replaceNamedHtmlEntity(match: string, name: string): string {
  if (name === "amp") return "&";
  if (name in NAMED_ENTITY_MAP) return NAMED_ENTITY_MAP[name];
  const lower = name.toLowerCase();
  return lower in NAMED_ENTITY_MAP ? NAMED_ENTITY_MAP[lower] : match;
}

/** Decodes numeric, hex, and named HTML entities including double-encoded sequences. */
export function unescapeHtmlEntities(text: string): string {
  const namedEntityRegex = /&([a-zA-Z0-9]+);/g;
  const decodeOnce = (input: string): string => {
    const decodedHex = input.replace(/&#x([0-9a-fA-F]+);/g, (_m: string, hex: string): string => {
      const code = parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
    const decodedDecimal = decodedHex.replace(/&#(\d+);/g, (_m: string, dec: string): string => {
      const code = parseInt(dec, 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
    const decodedNamed = decodedDecimal.replace(namedEntityRegex, replaceNamedHtmlEntity);
    return decodedNamed;
  };
  return decodeOnce(decodeOnce(text)).replace(/\u00A0/g, " ");
}

function stripInlineHtml(text: string): string {
  return unescapeHtmlEntities(
    text
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Parses ISO-8601 durations (e.g. PT1H30M) or free-form minute/hour strings. */
export function parseIsoDuration(duration: string): number {
  if (!duration) return 0;
  const trimmed = duration.trim();
  const match = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i.exec(trimmed);
  if (match && (match[1] || match[2] || match[3] || match[4])) {
    const days = parseInt(match[1] || "0", 10);
    const hours = parseInt(match[2] || "0", 10);
    const minutes = parseInt(match[3] || "0", 10);
    const dayMinutes = days * 1440;
    const hourMinutes = hours * 60;
    return dayMinutes + hourMinutes + minutes;
  }
  const hourMatch = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i.exec(trimmed);
  const minMatch = /(\d+)\s*(?:minutes?|mins?|m)\b/i.exec(trimmed);
  const hours = hourMatch ? Math.round(parseFloat(hourMatch[1]) * 60) : 0;
  const mins = minMatch ? parseInt(minMatch[1], 10) : 0;
  return hours + mins;
}

function isRecipeTypeValue(rawType: unknown): boolean {
  const checkSingle = (candidate: unknown): boolean => {
    if (typeof candidate !== "string") return false;
    const normalized = candidate.trim().toLowerCase();
    return (
      normalized === "recipe" ||
      normalized.endsWith("/recipe") ||
      normalized.endsWith(":recipe")
    );
  };
  return Array.isArray(rawType) ? rawType.some(checkSingle) : checkSingle(rawType);
}

function collectNodeIdMap(root: unknown): Map<string, Record<string, unknown>> {
  const idMap = new Map<string, Record<string, unknown>>();
  const visited = new Set<unknown>();

  const walk = (node: unknown): void => {
    if (!node || typeof node !== "object" || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) {
      for (const entry of node) walk(entry);
      return;
    }
    const obj = node as Record<string, unknown>;
    const rawId = obj["@id"];
    if (typeof rawId === "string" && rawId.trim() && Object.keys(obj).length > 1) {
      const id = rawId.trim();
      const existing = idMap.get(id);
      if (existing) {
        idMap.set(id, { ...existing, ...obj });
      } else {
        idMap.set(id, obj);
      }
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === "object") {
        walk(val);
      }
    }
  };

  walk(root);
  return idMap;
}

function resolveRefNode(node: unknown, idMap: Map<string, Record<string, unknown>>): unknown {
  if (!node || typeof node !== "object" || Array.isArray(node)) return node;
  const obj = node as Record<string, unknown>;
  const refId = obj["@id"];
  if (typeof refId === "string" && idMap.has(refId.trim()) && Object.keys(obj).length <= 2) {
    return idMap.get(refId.trim());
  }
  return obj;
}

function parseYieldValue(rawYield: unknown): { servings: number; servingsLabel?: string } {
  const inspectCandidate = (candidate: unknown): { num: number; label?: string } | null => {
    if (typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0) {
      return { num: Math.round(candidate) };
    }
    if (typeof candidate === "string") {
      const cleaned = stripInlineHtml(candidate);
      const match = /\d+/.exec(cleaned);
      if (match) {
        return { num: parseInt(match[0], 10), label: cleaned };
      }
    }
    return null;
  };

  if (Array.isArray(rawYield)) {
    let label: string | undefined;
    for (const item of rawYield) {
      if (typeof item === "string" && /[a-z]/i.test(item)) {
        label = stripInlineHtml(item);
      }
    }
    for (const item of rawYield) {
      const res = inspectCandidate(item);
      if (res) {
        return { servings: Math.max(1, res.num), servingsLabel: label || res.label };
      }
    }
    return { servings: 4, servingsLabel: label };
  }

  const single = inspectCandidate(rawYield);
  return single
    ? { servings: Math.max(1, single.num), servingsLabel: single.label }
    : { servings: 4 };
}

function extractInstructionTexts(node: unknown): string[] {
  if (typeof node === "string") {
    return stripInlineHtml(node)
      .split(/\r?\n/)
      .map((l: string): string => l.trim())
      .filter(Boolean);
  }
  if (Array.isArray(node)) {
    const out: string[] = [];
    for (const entry of node) {
      out.push(...extractInstructionTexts(entry));
    }
    return out;
  }
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if (obj.text !== undefined && obj.text !== null) {
      return extractInstructionTexts(String(obj.text));
    }
    if (Array.isArray(obj.itemListElement)) {
      return extractInstructionTexts(obj.itemListElement);
    }
    if (typeof obj.name === "string" && obj.name.trim()) {
      return [stripInlineHtml(obj.name)];
    }
  }
  return [];
}

function parseDirectionGroupsFromJsonLd(rawInstructions: unknown): DirectionGroup[] {
  const groups: DirectionGroup[] = [];
  let defaultSteps: Step[] = [];
  let seq = 1;

  const flushDefault = (): void => {
    if (defaultSteps.length > 0) {
      groups.push({ steps: defaultSteps });
      defaultSteps = [];
    }
  };

  const isSectionNode = (obj: Record<string, unknown>): boolean => {
    const t = obj["@type"];
    const hasType = typeof t === "string"
      ? t.toLowerCase().includes("howtosection")
      : Array.isArray(t) && t.some((v) => String(v).toLowerCase().includes("howtosection"));
    return hasType || (Array.isArray(obj.itemListElement) && typeof obj.name === "string" && !obj.text);
  };

  const items = Array.isArray(rawInstructions)
    ? rawInstructions
    : rawInstructions && typeof rawInstructions === "object"
      ? [rawInstructions]
      : typeof rawInstructions === "string"
        ? stripInlineHtml(rawInstructions).split(/\r?\n/).filter(Boolean)
        : [];

  for (const item of items) {
    if (item && typeof item === "object" && isSectionNode(item as Record<string, unknown>)) {
      flushDefault();
      const secObj = item as Record<string, unknown>;
      const heading = secObj.name ? stripInlineHtml(String(secObj.name)) : undefined;
      const sectionSteps: Step[] = [];
      for (const text of extractInstructionTexts(secObj.itemListElement)) {
        sectionSteps.push({ id: `step-${seq}`, text });
        seq += 1;
      }
      if (sectionSteps.length > 0) {
        groups.push({ heading, steps: sectionSteps });
      }
      continue;
    }

    for (const text of extractInstructionTexts(item)) {
      defaultSteps.push({ id: `step-${seq}`, text });
      seq += 1;
    }
  }

  flushDefault();
  return groups.length > 0 ? groups : [{ steps: [] }];
}

function normalizeImageUrl(raw: string, baseUrl?: string): string | null {
  let trimmed = unescapeHtmlEntities(raw).trim();
  if (!trimmed || trimmed.startsWith("data:image/svg")) return null;
  if (trimmed.startsWith("//")) {
    trimmed = `https:${trimmed}`;
  } else if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("data:image/")) {
    if (!baseUrl) return null;
    try {
      trimmed = new URL(trimmed, baseUrl).toString();
    } catch {
      return null;
    }
  }
  const hasHttpScheme = /^https?:\/\//i.test(trimmed);
  const hasImageDataUri = trimmed.startsWith("data:image/");
  return hasHttpScheme || hasImageDataUri ? trimmed : null;
}

function scoreImageCandidate(url: string, meta?: Record<string, unknown>): number {
  let score = 0;
  const w = Number(meta?.width);
  const h = Number(meta?.height);
  if (Number.isFinite(w) && w > 0) score += w;
  if (Number.isFinite(h) && h > 0) score += h * 0.5;

  const sizeDimMatch = /[-_](\d{3,4})x(\d{3,4})|\bfit=(\d+)%2C(\d+)|[?&]w=(\d{3,4})/i.exec(url);
  if (sizeDimMatch) {
    const dimW = parseInt(sizeDimMatch[1] || sizeDimMatch[3] || sizeDimMatch[5] || "0", 10);
    if (dimW > 0 && dimW < 520) score -= 500;
    else if (dimW >= 600) score += dimW;
  } else if (!/[?&]resize=/i.test(url)) {
    score += 200;
  }
  if (/150x150|225%2C126|thumbnail/i.test(url)) {
    score -= 400;
  }
  return score;
}

function extractImageUrls(
  rawImage: unknown,
  idMap: Map<string, Record<string, unknown>>,
  baseUrl?: string
): string[] {
  const candidates: Array<{ url: string; score: number }> = [];
  const seen = new Set<string>();

  const collect = (node: unknown): void => {
    if (!node) return;
    if (typeof node === "string") {
      const normalized = normalizeImageUrl(node, baseUrl);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        candidates.push({ url: normalized, score: scoreImageCandidate(normalized) });
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const entry of node) collect(entry);
      return;
    }
    if (typeof node === "object") {
      const resolved = resolveRefNode(node, idMap);
      if (!resolved || typeof resolved !== "object" || Array.isArray(resolved)) return;
      const obj = resolved as Record<string, unknown>;
      for (const key of ["url", "contentUrl", "thumbnailUrl"] as const) {
        const candidateUrl = obj[key];
        if (typeof candidateUrl === "string") {
          const normalized = normalizeImageUrl(candidateUrl, baseUrl);
          if (normalized && !seen.has(normalized)) {
            seen.add(normalized);
            candidates.push({ url: normalized, score: scoreImageCandidate(normalized, obj) });
          }
        }
      }
    }
  };

  collect(rawImage);
  if (candidates.length <= 1) {
    return candidates.map((c) => c.url);
  }
  candidates.sort((a, b) => b.score - a.score);
  return [candidates[0].url];
}

function extractAuthorName(
  rawAuthor: unknown,
  rawPublisher: unknown,
  idMap: Map<string, Record<string, unknown>>
): string | undefined {
  const fromNode = (node: unknown): string | undefined => {
    if (!node) return undefined;
    if (typeof node === "string") return stripInlineHtml(node) || undefined;
    if (Array.isArray(node)) {
      for (const entry of node) {
        const res = fromNode(entry);
        if (res) return res;
      }
      return undefined;
    }
    if (typeof node === "object") {
      const resolved = resolveRefNode(node, idMap);
      if (!resolved || typeof resolved !== "object" || Array.isArray(resolved)) return undefined;
      const obj = resolved as Record<string, unknown>;
      if (typeof obj.name === "string" && obj.name.trim()) {
        return stripInlineHtml(obj.name);
      }
    }
    return undefined;
  };
  return fromNode(rawPublisher) || fromNode(rawAuthor);
}

function parseAggregateRating(
  rawRating: unknown,
  idMap: Map<string, Record<string, unknown>>
): RecipeRating {
  if (!rawRating || typeof rawRating !== "object") return 0;
  const resolved = resolveRefNode(rawRating, idMap);
  if (!resolved || typeof resolved !== "object" || Array.isArray(resolved)) return 0;
  const obj = resolved as Record<string, unknown>;
  const rawVal = parseFloat(String(obj.ratingValue ?? ""));
  if (!Number.isFinite(rawVal) || rawVal <= 0) return 0;
  const best = parseFloat(String(obj.bestRating ?? "5"));
  const normalized = Number.isFinite(best) && best > 0 && best !== 5 ? (rawVal / best) * 5 : rawVal;
  return Math.min(5, Math.max(0, Math.round(normalized))) as RecipeRating;
}

function extractStringList(rawVal: unknown): string[] {
  if (!rawVal) return [];
  if (Array.isArray(rawVal)) {
    return rawVal
      .flatMap((entry) => String(entry).split(","))
      .map((s) => stripInlineHtml(s))
      .filter(Boolean);
  }
  return String(rawVal)
    .split(",")
    .map((s) => stripInlineHtml(s))
    .filter(Boolean);
}

function extractNutritionRecord(rawNutrition: unknown): Record<string, string> | undefined {
  if (!rawNutrition || typeof rawNutrition !== "object" || Array.isArray(rawNutrition)) {
    return undefined;
  }
  const obj = rawNutrition as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith("@") || v === null || v === undefined) continue;
    const text = stripInlineHtml(String(v));
    if (text) out[k] = text;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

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
