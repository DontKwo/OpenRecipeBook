import type { Recipe, DictionaryIngredient, Ingredient } from "../recipe/types";
import { BUILT_IN_INGREDIENTS } from "../../data/defaultIngredients";
import { getRecipePortions } from "../recipe/portions";
import { parseIngredient, UNIT_CANONICAL_MAP } from "../scaling/parseIngredient";
import { BUILT_IN_UNIT_DEFINITIONS, DEFAULT_VOLUME_TO_ML } from "../scaling/universalConverter";
import { NUTRITION_REFERENCES, type NutritionReference } from "./nutritionReferences";
import { getSamplePortion } from "./samplePortions";
import { cleanIngredientName } from "../ingredients/matcher";

export interface NutrientProfile {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber: number;
  sugar: number;
  sodium: number;
}

export interface EstimatedIngredientNutrients {
  ingredientRaw: string;
  ingredientName: string;
  weightGrams: number;
  nutrients: NutrientProfile;
  matched: boolean;
}

export interface RecipeNutritionEstimate {
  perServing: NutrientProfile;
  totalBatch: NutrientProfile;
  servings: number;
  servingSize: string;
  assumptions?: string;
  matchedCount: number;
  totalIngredientsCount: number;
  coveragePercent: number;
  items: EstimatedIngredientNutrients[];
}

// USDA FoodData Central reference values per 100 grams
export const USDA_NUTRIENT_DATABASE: Record<string, NutrientProfile> = {
  "all-purpose flour": { calories: 364, protein: 10.3, fat: 1.0, carbs: 76.3, fiber: 2.7, sugar: 0.3, sodium: 2 },
  "flour": { calories: 364, protein: 10.3, fat: 1.0, carbs: 76.3, fiber: 2.7, sugar: 0.3, sodium: 2 },
  "bread flour": { calories: 366, protein: 12.7, fat: 1.3, carbs: 73.8, fiber: 2.4, sugar: 0.3, sodium: 2 },
  "whole wheat flour": { calories: 339, protein: 13.7, fat: 1.9, carbs: 72.6, fiber: 12.2, sugar: 0.4, sodium: 5 },
  "granulated sugar": { calories: 387, protein: 0, fat: 0, carbs: 99.9, fiber: 0, sugar: 99.8, sodium: 1 },
  "sugar": { calories: 387, protein: 0, fat: 0, carbs: 99.9, fiber: 0, sugar: 99.8, sodium: 1 },
  "brown sugar": { calories: 380, protein: 0.1, fat: 0, carbs: 98.1, fiber: 0, sugar: 97.0, sodium: 28 },
  "powdered sugar": { calories: 389, protein: 0, fat: 0, carbs: 99.5, fiber: 0, sugar: 97.7, sodium: 2 },
  "butter": { calories: 717, protein: 0.9, fat: 81.1, carbs: 0.1, fiber: 0, sugar: 0.1, sodium: 643 },
  "unsalted butter": { calories: 717, protein: 0.9, fat: 81.1, carbs: 0.1, fiber: 0, sugar: 0.1, sodium: 11 },
  "whole milk": { calories: 61, protein: 3.2, fat: 3.3, carbs: 4.8, fiber: 0, sugar: 5.1, sodium: 43 },
  "milk": { calories: 61, protein: 3.2, fat: 3.3, carbs: 4.8, fiber: 0, sugar: 5.1, sodium: 43 },
  "egg": { calories: 143, protein: 12.6, fat: 9.5, carbs: 0.7, fiber: 0, sugar: 0.4, sodium: 142 },
  "eggs": { calories: 143, protein: 12.6, fat: 9.5, carbs: 0.7, fiber: 0, sugar: 0.4, sodium: 142 },
  "olive oil": { calories: 884, protein: 0, fat: 100.0, carbs: 0, fiber: 0, sugar: 0, sodium: 2 },
  "vegetable oil": { calories: 884, protein: 0, fat: 100.0, carbs: 0, fiber: 0, sugar: 0, sodium: 0 },
  "canola oil": { calories: 884, protein: 0, fat: 100.0, carbs: 0, fiber: 0, sugar: 0, sodium: 0 },
  "salt": { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, sodium: 38758 },
  "kosher salt": { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, sodium: 38758 },
  "rolled oats": { calories: 379, protein: 13.2, fat: 6.5, carbs: 67.7, fiber: 10.1, sugar: 1.0, sodium: 6 },
  "oats": { calories: 379, protein: 13.2, fat: 6.5, carbs: 67.7, fiber: 10.1, sugar: 1.0, sodium: 6 },
  "honey": { calories: 304, protein: 0.3, fat: 0, carbs: 82.4, fiber: 0.2, sugar: 82.1, sodium: 4 },
  "maple syrup": { calories: 260, protein: 0, fat: 0.1, carbs: 67.0, fiber: 0, sugar: 60.5, sodium: 12 },
  "chicken breast": { calories: 165, protein: 31.0, fat: 3.6, carbs: 0, fiber: 0, sugar: 0, sodium: 74 },
  "chicken thigh": { calories: 209, protein: 26.0, fat: 10.9, carbs: 0, fiber: 0, sugar: 0, sodium: 84 },
  "ground beef": { calories: 254, protein: 17.2, fat: 20.0, carbs: 0, fiber: 0, sugar: 0, sodium: 66 },
  "salmon": { calories: 208, protein: 20.4, fat: 13.4, carbs: 0, fiber: 0, sugar: 0, sodium: 59 },
  "yellow onion": { calories: 40, protein: 1.1, fat: 0.1, carbs: 9.3, fiber: 1.7, sugar: 4.2, sodium: 4 },
  "onion": { calories: 40, protein: 1.1, fat: 0.1, carbs: 9.3, fiber: 1.7, sugar: 4.2, sodium: 4 },
  "garlic": { calories: 149, protein: 6.4, fat: 0.5, carbs: 33.1, fiber: 2.1, sugar: 1.0, sodium: 17 },
  "carrot": { calories: 41, protein: 0.9, fat: 0.2, carbs: 9.6, fiber: 2.8, sugar: 4.7, sodium: 69 },
  "celery": { calories: 16, protein: 0.7, fat: 0.2, carbs: 3.0, fiber: 1.6, sugar: 1.3, sodium: 80 },
  "russet potato": { calories: 77, protein: 2.0, fat: 0.1, carbs: 17.5, fiber: 2.2, sugar: 0.8, sodium: 6 },
  "potato": { calories: 77, protein: 2.0, fat: 0.1, carbs: 17.5, fiber: 2.2, sugar: 0.8, sodium: 6 },
  "roma tomato": { calories: 18, protein: 0.9, fat: 0.2, carbs: 3.9, fiber: 1.2, sugar: 2.6, sodium: 5 },
  "tomato": { calories: 18, protein: 0.9, fat: 0.2, carbs: 3.9, fiber: 1.2, sugar: 2.6, sodium: 5 },
  "white rice": { calories: 365, protein: 7.1, fat: 0.7, carbs: 80.0, fiber: 1.3, sugar: 0.1, sodium: 5 },
  "black beans": { calories: 341, protein: 21.6, fat: 1.4, carbs: 62.4, fiber: 15.2, sugar: 2.1, sodium: 5 },
  "cheddar cheese": { calories: 403, protein: 24.9, fat: 33.1, carbs: 1.3, fiber: 0, sugar: 0.5, sodium: 621 },
  "parmesan cheese": { calories: 431, protein: 38.5, fat: 28.6, carbs: 4.1, fiber: 0, sugar: 0.9, sodium: 1529 },
  "heavy cream": { calories: 345, protein: 2.8, fat: 37.0, carbs: 2.8, fiber: 0, sugar: 2.9, sodium: 38 },
  "greek yogurt": { calories: 97, protein: 9.0, fat: 5.0, carbs: 4.0, fiber: 0, sugar: 4.0, sodium: 35 },
  "lemon": { calories: 29, protein: 1.1, fat: 0.3, carbs: 9.3, fiber: 2.8, sugar: 2.5, sodium: 2 },
  "lemon juice": { calories: 22, protein: 0.4, fat: 0.2, carbs: 6.9, fiber: 0.3, sugar: 2.5, sodium: 1 },
  "apple": { calories: 52, protein: 0.3, fat: 0.2, carbs: 13.8, fiber: 2.4, sugar: 10.4, sodium: 1 },
  "banana": { calories: 89, protein: 1.1, fat: 0.3, carbs: 22.8, fiber: 2.6, sugar: 12.2, sodium: 1 },
  "blueberry": { calories: 57, protein: 0.7, fat: 0.3, carbs: 14.5, fiber: 2.4, sugar: 9.9, sodium: 1 },
  "blueberries": { calories: 57, protein: 0.7, fat: 0.3, carbs: 14.5, fiber: 2.4, sugar: 9.9, sodium: 1 },
  "chocolate chips": { calories: 479, protein: 4.2, fat: 28.0, carbs: 63.5, fiber: 5.8, sugar: 54.0, sodium: 8 },
  "cocoa powder": { calories: 228, protein: 19.6, fat: 13.7, carbs: 57.9, fiber: 33.2, sugar: 1.8, sodium: 21 },
  "peanut butter": { calories: 588, protein: 25.1, fat: 50.4, carbs: 20.0, fiber: 6.0, sugar: 9.2, sodium: 458 },
  "almonds": { calories: 579, protein: 21.2, fat: 49.9, carbs: 21.6, fiber: 12.5, sugar: 4.4, sodium: 1 },
  "walnuts": { calories: 654, protein: 15.2, fat: 65.2, carbs: 13.7, fiber: 6.7, sugar: 2.6, sodium: 2 },
  "soy sauce": { calories: 53, protein: 8.1, fat: 0.6, carbs: 4.9, fiber: 0.8, sugar: 0.4, sodium: 5493 },
  "baking powder": { calories: 53, protein: 0, fat: 0, carbs: 27.7, fiber: 0, sugar: 0, sodium: 10600 },
  "baking soda": { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, sodium: 27360 },
  "vanilla extract": { calories: 288, protein: 0.1, fat: 0.1, carbs: 12.7, fiber: 0, sugar: 12.6, sodium: 9 },
  "cinnamon": { calories: 247, protein: 4.0, fat: 1.2, carbs: 80.6, fiber: 53.1, sugar: 2.2, sodium: 10 },
  "black pepper": { calories: 251, protein: 10.4, fat: 3.3, carbs: 64.0, fiber: 25.3, sugar: 0.6, sodium: 20 },
  "pasta": { calories: 371, protein: 13.0, fat: 1.5, carbs: 74.7, fiber: 3.2, sugar: 2.7, sodium: 6 },
  "bread crumbs": { calories: 395, protein: 13.4, fat: 5.3, carbs: 71.9, fiber: 4.5, sugar: 6.1, sodium: 732 },
  "mayonnaise": { calories: 680, protein: 1.0, fat: 74.9, carbs: 0.6, fiber: 0, sugar: 0.6, sodium: 635 },
  "mustard": { calories: 60, protein: 3.7, fat: 3.3, carbs: 5.8, fiber: 3.3, sugar: 0.9, sodium: 1110 },
  "chicken broth": { calories: 15, protein: 2.5, fat: 0.5, carbs: 0.5, fiber: 0, sugar: 0.4, sodium: 343 },
  "beef broth": { calories: 15, protein: 2.5, fat: 0.5, carbs: 0.5, fiber: 0, sugar: 0.4, sodium: 343 },
  "red wine": { calories: 85, protein: 0.1, fat: 0, carbs: 2.6, fiber: 0, sugar: 0.6, sodium: 4 },
  "white wine": { calories: 82, protein: 0.1, fat: 0, carbs: 2.6, fiber: 0, sugar: 1.0, sodium: 5 },
  "water": { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, sodium: 0 }
};

const ZERO: NutrientProfile = { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, sodium: 0 };

const FOOD_ALIASES: Record<string, string> = {
  "white chocolate chips": "white chocolate",
  "rice krispies cereal": "crispy rice cereal",
  "rice krispies": "crispy rice cereal",
  "mini marshmallows": "marshmallows",
  "mini chocolate chips": "chocolate chips",
  "white sugar": "granulated sugar",
  "confectioners sugar": "powdered sugar",
  "white hominy": "white hominy",
  "condensed chicken broth": "chicken broth",
  "whole corn kernels": "corn kernels",
  "canola": "canola oil",
  "green chile peppers": "green chiles",
  "green chilies": "green chiles",
  "monterey jack": "monterey jack cheese",
  "bacons": "bacon",
  "white american cheese": "american cheese",
  "elbow macaroni": "pasta",
  "macaroni": "pasta",
  "oil": "vegetable oil",
  "rice": "white rice",
  "rapid rise instant yeast": "active dry yeast",
  "instant yeast": "active dry yeast",
  "pure vanilla extract": "vanilla extract",
  "sea salt": "salt",
  "salted butter": "butter",
  "heavy whipping cream": "heavy cream",
  "hot sausage": "pork sausage",
  "sage sausage": "pork sausage",
  "lemon slices": "lemon",
  "ground cumin": "cumin"
};

const CUP_WEIGHTS: Record<string, number> = {
  "all-purpose flour": 125, flour: 125, "bread flour": 127, "whole wheat flour": 120,
  "granulated sugar": 200, sugar: 200, "brown sugar": 220, "powdered sugar": 120,
  butter: 227, "unsalted butter": 227, "whole milk": 244, milk: 244,
  "olive oil": 216, "canola oil": 218, "vegetable oil": 218,
  salt: 288, "kosher salt": 144, "rolled oats": 81, oats: 81, honey: 339, "maple syrup": 315,
  "white rice": 185, "black beans": 194, "cheddar cheese": 113, "parmesan cheese": 100,
  "greek yogurt": 245, "lemon juice": 244, "peanut butter": 258, "cocoa powder": 86,
  "soy sauce": 255, "baking powder": 230, "baking soda": 220, "vanilla extract": 208,
  "cinnamon": 124.8, "black pepper": 110.4, pasta: 105, "bread crumbs": 108,
  mayonnaise: 220, mustard: 249, "chicken broth": 244, "beef broth": 240,
  "red wine": 236, "white wine": 236, water: 237, garlic: 136
};

const PIECE_WEIGHTS: Record<string, number> = {
  egg: 50, eggs: 50, garlic: 3, onion: 150, "yellow onion": 150, potato: 173,
  "russet potato": 213, carrot: 61, lemon: 58, apple: 182, banana: 118, tomato: 123, "roma tomato": 90
};

function normalizedFood(name: string): string {
  return name.toLowerCase().replace(/\([^)]*\)/g, "").replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9-]+/g, " ").trim()
    .replace(/^(?:(?:can|cold|warm|large|medium|small|fresh|melted|ground|shredded|chopped|boneless|skinless|unsweetened) )+/, "");
}

const FOODS = new Map<string, NutritionReference>();
for (const [name, nutrients] of Object.entries(USDA_NUTRIENT_DATABASE)) {
  FOODS.set(name, { nutrients, cupGrams: CUP_WEIGHTS[name], pieceGrams: PIECE_WEIGHTS[name] });
}
for (const [name, reference] of Object.entries(NUTRITION_REFERENCES)) {
  FOODS.set(name, reference);
}
for (const [alias, key] of Object.entries(FOOD_ALIASES)) {
  const reference = FOODS.get(key);
  if (reference) FOODS.set(alias, reference);
}
FOODS.set("chicken breast", NUTRITION_REFERENCES["raw chicken breast"]);
FOODS.set("chicken breasts", NUTRITION_REFERENCES["raw chicken breast"]);
FOODS.set("almonds", { nutrients: USDA_NUTRIENT_DATABASE.almonds, cupGrams: 143 });
FOODS.set("walnuts", { nutrients: USDA_NUTRIENT_DATABASE.walnuts, cupGrams: 117 });
FOODS.set("blueberries", { nutrients: USDA_NUTRIENT_DATABASE.blueberries, cupGrams: 148 });

function findFood(name: string): NutritionReference | undefined {
  const normalized = normalizedFood(name);
  const choice = normalized.split(" or ")[0];
  const cleaned = cleanIngredientName(choice);
  return FOODS.get(name.toLowerCase()) ?? FOODS.get(choice) ?? FOODS.get(cleaned);
}

const DICTIONARY_INDEX = new Map<string, DictionaryIngredient>();
for (const ingredient of BUILT_IN_INGREDIENTS) {
  for (const name of [ingredient.name, ...ingredient.aliases]) {
    const key = normalizedFood(name);
    if (!DICTIONARY_INDEX.has(key)) DICTIONARY_INDEX.set(key, ingredient);
  }
}

function nutritionReference(item: DictionaryIngredient | undefined, text: string): NutritionReference | undefined {
  return findFood(text) ?? (item ? findFood(item.name) ?? findFood(item.id.replace(/-/g, " ")) : undefined);
}

const MEASURES = new Map(BUILT_IN_UNIT_DEFINITIONS.map((unit): [string, (typeof BUILT_IN_UNIT_DEFINITIONS)[number]] => [unit.key, unit]));

function measuredWeight(
  amount: number, unit: string | undefined, food: NutritionReference | undefined, ingredient: DictionaryIngredient | undefined
): number | undefined {
  if (!Number.isFinite(amount) || amount < 0) return undefined;
  if (amount === 0) return 0;
  const normalized = unit?.toLowerCase().trim();
  const canonical = normalized ? UNIT_CANONICAL_MAP[normalized] ?? normalized : "";
  const measure = MEASURES.get(canonical);
  if (canonical === "packet") return food === NUTRITION_REFERENCES["active dry yeast"] ? amount * 7 : undefined;
  if (measure?.family === "weight") return amount * measure.toBase;
  if (measure?.family === "volume") {
    const density = (ingredient?.user && ingredient.gramsPerMl) ||
      (food?.cupGrams ? food.cupGrams / DEFAULT_VOLUME_TO_ML.cup : ingredient?.gramsPerMl);
    return density ? amount * measure.toBase * density : undefined;
  }
  if (canonical === "stick" && (food?.nutrients === USDA_NUTRIENT_DATABASE.butter || food?.nutrients === USDA_NUTRIENT_DATABASE["unsalted butter"])) {
    return amount * 113.5;
  }
  return food?.pieceGrams && (!canonical || ["clove", "slice"].includes(canonical)) ? amount * food.pieceGrams : undefined;
}

export const estimateIngredientWeightGrams = (
  quantityValue: number, unit: string | undefined, dictItem: DictionaryIngredient | null
): number => measuredWeight(quantityValue, unit, dictItem ? nutritionReference(dictItem, dictItem.name) : undefined, dictItem ?? undefined) ?? 0;

export const lookupNutrients = (dictItem: DictionaryIngredient | null, rawText: string): NutrientProfile | null =>
  nutritionReference(dictItem ?? undefined, parseIngredient(rawText).ingredient.name ?? rawText)?.nutrients ?? null;

function mapNutrients(profile: NutrientProfile, map: (value: number, key: keyof NutrientProfile) => number): NutrientProfile {
  return {
    calories: map(profile.calories, "calories"), protein: map(profile.protein, "protein"), fat: map(profile.fat, "fat"),
    carbs: map(profile.carbs, "carbs"), fiber: map(profile.fiber, "fiber"), sugar: map(profile.sugar, "sugar"),
    sodium: map(profile.sodium, "sodium")
  };
}

function readIngredient(source: Ingredient): Ingredient {
  const parsed = parseIngredient(source.raw, source.id).ingredient;
  return {
    ...parsed, ...source, name: source.name ?? parsed.name, quantity: source.quantity ?? parsed.quantity,
    unit: source.unit ?? parsed.unit, note: parsed.note ?? source.note
  };
}

function weightForLine(item: Ingredient, food: NutritionReference | undefined, dictItem: DictionaryIngredient | undefined): number | undefined {
  if (!item.quantity) return undefined;
  const amount = item.quantity.kind === "single" ? item.quantity.value : (item.quantity.min + item.quantity.max) / 2;
  // Package sizes such as "2 (14 oz) cans tomatoes" are measured per can.
  if (item.unit === "can") {
    const packageSize = parseIngredient(item.note ?? "").ingredient;
    if (packageSize.quantity?.kind !== "single" || !packageSize.unit) return undefined;
    return measuredWeight(amount * packageSize.quantity.value, packageSize.unit, food, dictItem);
  }
  const weight = measuredWeight(amount, item.unit, food, dictItem);
  if (weight === undefined || !item.note?.startsWith("+")) return weight;
  const addition = parseIngredient(item.note.slice(1)).ingredient;
  if (addition.quantity?.kind !== "single" || !addition.unit) return weight;
  const addedWeight = measuredWeight(addition.quantity.value, addition.unit, food, dictItem);
  return addedWeight === undefined ? undefined : weight + addedWeight;
}

const displayNumber = (value: number, key: keyof NutrientProfile): number =>
  key === "calories" || key === "sodium" ? Math.round(value) : Math.round(value * 10) / 10;

export function calculateRecipeNutrition(
  recipe: Recipe,
  multiplier: number = 1,
  dictionary: DictionaryIngredient[] = []
): RecipeNutritionEstimate {
  const userDictionary = new Map<string, DictionaryIngredient>();
  for (const item of dictionary) {
    for (const name of [item.name, ...item.aliases]) userDictionary.set(normalizedFood(name), item);
  }
  const portions = getRecipePortions(recipe, multiplier);
  const sample = getSamplePortion(recipe);
  const items: EstimatedIngredientNutrients[] = [];
  let total = { ...ZERO };
  let matchedCount = 0;
  let usedSampleAssumption = false;

  for (const group of recipe.ingredientGroups) {
    for (const source of group.items) {
      if (!source.raw.trim()) continue;
      const item = readIngredient(source);
      const override = sample?.ingredients?.[source.raw.trim()];
      let name = item.name || item.raw;
      if (item.unit === "oz" && /^can\b/i.test(name) && /\bblack beans\b/i.test(name)) name = "canned black beans";
      if (/^sticks? butter\b/i.test(name) && !item.unit) {
        item.unit = "stick";
        name = "butter";
      }
      const dictItem = userDictionary.get(normalizedFood(name)) ?? DICTIONARY_INDEX.get(normalizedFood(name));
      const reference = override ? FOODS.get(override.food) : nutritionReference(dictItem, name);
      const grams = override?.grams ?? weightForLine(item, reference, dictItem);
      const matched = reference !== undefined && grams !== undefined;
      const weight = (grams ?? 0) * (item.scalable || override ? multiplier : 1);
      const nutrients = matched ? mapNutrients(reference.nutrients, (value): number => value * weight / 100) : ZERO;
      if (matched) {
        matchedCount += 1;
        usedSampleAssumption ||= Boolean(override);
        total = mapNutrients(total, (value, key): number => value + nutrients[key]);
      }
      items.push({
        ingredientRaw: item.raw, ingredientName: override?.food ?? dictItem?.name ?? name,
        weightGrams: Math.round(weight * 10) / 10, nutrients: mapNutrients(nutrients, displayNumber), matched
      });
    }
  }

  return {
    perServing: mapNutrients(total, (value, key): number => displayNumber(value / portions.servings, key)),
    totalBatch: mapNutrients(total, displayNumber),
    servings: portions.servings,
    servingSize: portions.servingSize,
    assumptions: (usedSampleAssumption || sample?.servings === (recipe.servings || 1)) ? sample?.assumptions : undefined,
    matchedCount,
    totalIngredientsCount: items.length,
    coveragePercent: items.length ? Math.floor(matchedCount / items.length * 100) : 0,
    items
  };
}
