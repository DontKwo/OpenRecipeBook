import type { DictionaryIngredient, UnitFamily } from "../recipe/types";

export interface ParseIngredientsResult {
  ok: boolean;
  items: DictionaryIngredient[];
  skippedCount: number;
  error?: string;
}

export interface MergeIngredientsResult {
  merged: DictionaryIngredient[];
  addedCount: number;
  updatedCount: number;
}

const VALID_UNIT_FAMILIES = new Set<UnitFamily>(["volume", "weight", "count"]);

function normalizeUnitFamily(raw: unknown): UnitFamily {
  if (typeof raw === "string" && VALID_UNIT_FAMILIES.has(raw as UnitFamily)) {
    return raw as UnitFamily;
  }
  return "volume";
}

function normalizeAliases(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item: unknown): string => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw.split(",").map((s: string): string => s.trim()).filter(Boolean);
  }
  return [];
}

function normalizeIngredientEntry(raw: unknown, index: number): DictionaryIngredient | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const nameRaw = typeof obj.name === "string" ? obj.name.trim() : "";
  if (!nameRaw) {
    return null;
  }
  const densityRaw = typeof obj.gramsPerMl === "number"
    ? obj.gramsPerMl
    : typeof obj.gramsPerMl === "string" && obj.gramsPerMl.trim()
      ? parseFloat(obj.gramsPerMl)
      : NaN;

  const idRaw = typeof obj.id === "string" && obj.id.trim()
    ? obj.id.trim()
    : `user-ing-${Date.now()}-${index}`;

  const aisleRaw = typeof obj.aisle === "string" && obj.aisle.trim()
    ? obj.aisle.trim()
    : "Pantry";

  return {
    id: idRaw,
    name: nameRaw.toLowerCase(),
    aliases: normalizeAliases(obj.aliases),
    family: typeof obj.family === "string" && obj.family.trim() ? obj.family.trim() : undefined,
    aisle: aisleRaw,
    unitFamily: normalizeUnitFamily(obj.unitFamily),
    gramsPerMl: Number.isFinite(densityRaw) && densityRaw > 0 ? densityRaw : undefined,
    densitySource: typeof obj.densitySource === "string" ? obj.densitySource : undefined,
    substitutions: Array.isArray(obj.substitutions) ? obj.substitutions : undefined,
    user: true
  };
}

export function serializeUserIngredientsJson(items: DictionaryIngredient[]): string {
  return JSON.stringify(items, null, 2);
}

// Parse JSON ingredient exports supporting raw arrays or { ingredients / userIngredients } envelopes.
export function parseImportedIngredientsJson(rawText: string): ParseIngredientsResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err: unknown) {
    return {
      ok: false,
      items: [],
      skippedCount: 0,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  let rawList: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.userIngredients)) {
      rawList = obj.userIngredients;
    } else if (Array.isArray(obj.ingredients)) {
      rawList = obj.ingredients;
    }
  }

  if (!rawList) {
    return {
      ok: false,
      items: [],
      skippedCount: 0,
      error: "Expected a JSON array of ingredients or an object with an ingredients list."
    };
  }

  const items: DictionaryIngredient[] = [];
  let skippedCount = 0;

  for (let i = 0; i < rawList.length; i += 1) {
    const normalized = normalizeIngredientEntry(rawList[i], i);
    if (normalized) {
      items.push(normalized);
    } else {
      skippedCount += 1;
    }
  }

  if (items.length === 0 && rawList.length > 0) {
    return {
      ok: false,
      items: [],
      skippedCount,
      error: "No valid ingredients with a non-empty name were found in file."
    };
  }

  return {
    ok: true,
    items,
    skippedCount
  };
}

// Merge imported ingredients into existing custom dictionary entries by ID or normalized name.
export function mergeUserIngredients(
  existing: DictionaryIngredient[],
  incoming: DictionaryIngredient[]
): MergeIngredientsResult {
  const byId = new Map<string, DictionaryIngredient>();
  const idByName = new Map<string, string>();

  for (const item of existing) {
    byId.set(item.id, item);
    idByName.set(item.name.trim().toLowerCase(), item.id);
  }

  let addedCount = 0;
  let updatedCount = 0;

  for (const item of incoming) {
    const normName = item.name.trim().toLowerCase();
    const matchedId = byId.has(item.id) ? item.id : idByName.get(normName);
    if (matchedId) {
      const targetId = matchedId;
      byId.set(targetId, { ...item, id: targetId, user: true });
      updatedCount += 1;
    } else {
      byId.set(item.id, { ...item, user: true });
      idByName.set(normName, item.id);
      addedCount += 1;
    }
  }

  return {
    merged: Array.from(byId.values()),
    addedCount,
    updatedCount
  };
}
