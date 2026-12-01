import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { BUILT_IN_INGREDIENTS } from "../../data/defaultIngredients";
import { calculateRecipeNutrition } from "../nutrition/nutritionCalculator";

export interface NutritionDisplayEntry {
  label: string;
  value: string;
}

export interface ResolvedRecipeNutrition {
  entries: NutritionDisplayEntry[];
  isEstimated: boolean;
  servings: number;
  coveragePercent?: number;
}

const NUTRITION_LABEL_MAP: Record<string, string> = {
  calories: "Calories",
  proteincontent: "Protein",
  protein: "Protein",
  fatcontent: "Total Fat",
  fat: "Total Fat",
  saturatedfatcontent: "Saturated Fat",
  unsaturatedfatcontent: "Unsaturated Fat",
  transfatcontent: "Trans Fat",
  carbohydratecontent: "Carbohydrates",
  carbohydrates: "Carbohydrates",
  carbs: "Carbohydrates",
  fibercontent: "Dietary Fiber",
  fiber: "Dietary Fiber",
  sugarcontent: "Total Sugars",
  sugar: "Total Sugars",
  sodiumcontent: "Sodium",
  sodium: "Sodium",
  cholesterolcontent: "Cholesterol",
  servingsize: "Serving Size"
};

/** Formats schema.org or custom nutrition keys into human-readable labels. */
export function formatNutritionKeyLabel(rawKey: string): string {
  const normalized = rawKey.trim().toLowerCase().replace(/[^a-z]/g, "");
  if (normalized in NUTRITION_LABEL_MAP) {
    return NUTRITION_LABEL_MAP[normalized];
  }
  const spaced = rawKey
    .replace(/Content$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!spaced) return rawKey;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Resolves explicit recipe nutrition or estimates per-serving nutrition via USDA lookup. */
export function resolveRecipeNutrition(
  recipe: Recipe,
  userIngredients: DictionaryIngredient[] = []
): ResolvedRecipeNutrition | null {
  if (recipe.nutrition) {
    const entries: NutritionDisplayEntry[] = [];
    for (const [k, v] of Object.entries(recipe.nutrition)) {
      if (v === undefined || v === null) continue;
      const trimmedVal = String(v).trim();
      if (!trimmedVal || k.startsWith("@")) continue;
      entries.push({
        label: formatNutritionKeyLabel(k),
        value: trimmedVal
      });
    }
    if (entries.length > 0) {
      return {
        entries,
        isEstimated: false,
        servings: Math.max(1, recipe.servings || 1)
      };
    }
  }

  const hasIngredients = recipe.ingredientGroups.some((g) => g.items.length > 0);
  if (!hasIngredients) {
    return null;
  }

  const dict = [...BUILT_IN_INGREDIENTS, ...userIngredients];
  const est = calculateRecipeNutrition(recipe, 1, dict);
  if (est.matchedCount === 0 && est.perServing.calories <= 0) {
    return null;
  }

  return {
    isEstimated: true,
    servings: est.servings,
    coveragePercent: est.coveragePercent,
    entries: [
      { label: "Calories", value: `${est.perServing.calories} kcal` },
      { label: "Protein", value: `${est.perServing.protein} g` },
      { label: "Total Fat", value: `${est.perServing.fat} g` },
      { label: "Carbohydrates", value: `${est.perServing.carbs} g` },
      { label: "Dietary Fiber", value: `${est.perServing.fiber} g` },
      { label: "Total Sugars", value: `${est.perServing.sugar} g` },
      { label: "Sodium", value: `${est.perServing.sodium} mg` }
    ]
  };
}
