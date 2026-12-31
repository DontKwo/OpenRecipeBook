import { strFromU8, unzipSync } from "fflate";
import type { Recipe } from "../recipe/types";
import { parseSchemaRecipeJsonLd } from "./jsonld";

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function namedValue(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (!isObject(value)) return undefined;
  return asString(value.name) || asString(value.label);
}

function namedList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(namedValue).filter((entry): entry is string => Boolean(entry));
}

function duration(value: unknown): string | undefined {
  const raw = asString(value);
  if (!raw) return undefined;
  if (/^P/i.test(raw)) return raw;
  if (/^\d+(?:\.\d+)?$/.test(raw)) return `PT${Math.round(Number(raw))}M`;
  return raw;
}

function numberFrom(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = asString(value);
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function mealieIngredient(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (!isObject(value)) return null;
  const note = asString(value.note);
  if (note) return note;
  const amount = numberFrom(value.quantity) ?? numberFrom(value.amount);
  const unit = namedValue(value.unit);
  const food = namedValue(value.food) || asString(value.display) || asString(value.name);
  const parts = [amount === undefined ? undefined : String(amount), unit, food].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : null;
}

function instructionText(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (!isObject(value)) return null;
  return asString(value.text) || asString(value.instruction) || asString(value.description) || null;
}

function mealieToSchema(recipe: JsonObject): JsonObject {
  const ingredients = Array.isArray(recipe.recipeIngredient)
    ? recipe.recipeIngredient.map(mealieIngredient).filter((entry): entry is string => Boolean(entry))
    : Array.isArray(recipe.recipe_ingredient)
      ? recipe.recipe_ingredient.map(mealieIngredient).filter((entry): entry is string => Boolean(entry))
      : [];
  const rawSteps = recipe.recipeInstructions ?? recipe.recipe_instructions;
  const instructions = Array.isArray(rawSteps)
    ? rawSteps.map(instructionText).filter((entry): entry is string => Boolean(entry))
    : instructionText(rawSteps) || "";

  return {
    "@context": "https://schema.org", // noqa: 26
    "@type": "Recipe",
    name: asString(recipe.name) || asString(recipe.title) || "Untitled Mealie Recipe",
    description: asString(recipe.description),
    recipeYield: recipe.recipeYield ?? recipe.recipe_yield ?? recipe.recipeServings ?? recipe.recipe_servings,
    prepTime: duration(recipe.prepTime ?? recipe.prep_time ?? recipe.prepTimeSeconds),
    cookTime: duration(recipe.performTime ?? recipe.perform_time ?? recipe.cookTime ?? recipe.cook_time),
    totalTime: duration(recipe.totalTime ?? recipe.total_time ?? recipe.totalTimeSeconds),
    recipeIngredient: ingredients,
    recipeInstructions: instructions,
    recipeCategory: namedList(recipe.recipeCategory ?? recipe.recipe_category),
    keywords: namedList(recipe.tags),
    url: asString(recipe.orgURL ?? recipe.org_url),
    image: asString(recipe.image)
  };
}

function tandoorIngredient(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (!isObject(value)) return null;
  if (asString(value.note)) return asString(value.note) || null;
  const amount = numberFrom(value.amount);
  const unit = namedValue(value.unit);
  const food = namedValue(value.food) || asString(value.name);
  const parts = [amount === undefined ? undefined : String(amount), unit, food].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : null;
}

function tandoorToSchema(recipe: JsonObject): JsonObject {
  const steps = Array.isArray(recipe.steps) ? recipe.steps : [];
  const ingredients: string[] = [];
  const instructions: JsonObject[] = [];
  for (const rawStep of steps) {
    if (!isObject(rawStep)) continue;
    if (Array.isArray(rawStep.ingredients)) {
      ingredients.push(...rawStep.ingredients.map(tandoorIngredient).filter((entry): entry is string => Boolean(entry)));
    }
    const text = instructionText(rawStep);
    if (text) instructions.push({ "@type": "HowToStep", text });
  }
  if (ingredients.length === 0 && Array.isArray(recipe.ingredients)) {
    ingredients.push(...recipe.ingredients.map(tandoorIngredient).filter((entry): entry is string => Boolean(entry)));
  }

  return {
    "@context": "https://schema.org", // noqa: 26
    "@type": "Recipe",
    name: asString(recipe.name) || "Untitled Tandoor Recipe",
    description: asString(recipe.description),
    recipeYield: recipe.servings,
    prepTime: duration(recipe.working_time),
    cookTime: duration(recipe.waiting_time),
    recipeIngredient: ingredients,
    recipeInstructions: instructions,
    recipeCategory: namedList(recipe.keywords),
    keywords: namedList(recipe.keywords),
    url: asString(recipe.source_url),
    image: asString(recipe.image)
  };
}

function collectRecipeObjects(value: unknown): JsonObject[] {
  if (Array.isArray(value)) return value.filter(isObject);
  if (!isObject(value)) return [];
  for (const key of ["recipes", "items", "results"] as const) {
    if (Array.isArray(value[key])) return (value[key] as unknown[]).filter(isObject);
  }
  return [value];
}

function looksLikeRecipe(value: JsonObject): boolean {
  const hasName = Boolean(asString(value.name) || asString(value.title));
  const hasIngredients = Array.isArray(value.recipeIngredient) || Array.isArray(value.recipe_ingredient) || Array.isArray(value.ingredients);
  const hasInstructions = Array.isArray(value.recipeInstructions) || Array.isArray(value.recipe_instructions) || Array.isArray(value.steps);
  return hasName && (hasIngredients || hasInstructions);
}

/** Parse the schema.org JSON files stored by Nextcloud Cookbook. */
export function parseNextcloudCookbookJson(value: string | unknown): Recipe[] {
  const parsed = typeof value === "string" ? JSON.parse(value) as unknown : value;
  return parseSchemaRecipeJsonLd(parsed);
}

/** Parse Tandoor's JSON export, including its step-local ingredient records. */
export function parseTandoorRecipesJson(value: string | unknown): Recipe[] {
  const parsed = typeof value === "string" ? JSON.parse(value) as unknown : value;
  const recipes = collectRecipeObjects(parsed).filter(looksLikeRecipe);
  return parseSchemaRecipeJsonLd(recipes.map(tandoorToSchema));
}

/** Parse one or many Mealie recipe-export folders from a zip archive. */
export function parseMealieRecipesZip(zipBytes: Uint8Array): Recipe[] {
  const entries = unzipSync(zipBytes);
  const candidates: JsonObject[] = [];
  for (const [path, bytes] of Object.entries(entries)) {
    if (!path.toLowerCase().endsWith(".json") || path.toLowerCase().endsWith("database.json")) continue;
    try {
      const parsed = JSON.parse(strFromU8(bytes)) as unknown;
      candidates.push(...collectRecipeObjects(parsed).filter(looksLikeRecipe));
    } catch {
      // Ignore metadata and damaged entries; a valid export may contain unrelated JSON files.
    }
  }
  return parseSchemaRecipeJsonLd(candidates.map(mealieToSchema));
}
