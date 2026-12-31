import type { Recipe, DictionaryIngredient } from "../recipe/types";
import { calculateRecipeNutrition, type RecipeNutritionEstimate } from "../nutrition/nutritionCalculator";
import { getRecipePortions, getSourceServingSize } from "../recipe/portions";

export interface NutritionDisplayEntry {
  label: string;
  value: string;
}

export interface ResolvedRecipeNutrition {
  entries: NutritionDisplayEntry[];
  isEstimated: boolean;
  servings: number;
  servingSize: string;
  coveragePercent?: number;
  assumptions?: string;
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
  let spaced = rawKey.replace(/Content$/i, "").replace(/([a-z])([A-Z])/g, "$1 $2");
  spaced = spaced.replace(/[_-]+/g, " ").trim();
  if (!spaced) return rawKey;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Resolves explicit recipe nutrition or estimates per-serving nutrition via USDA lookup. */
export function resolveSuppliedNutrition(recipe: Recipe): ResolvedRecipeNutrition | null {
  if (recipe.nutrition) {
    const entries: NutritionDisplayEntry[] = [];
    for (const [k, v] of Object.entries(recipe.nutrition)) {
      if (v === undefined || v === null) continue;
      const trimmedVal = String(v).trim();
      if (!trimmedVal || k.startsWith("@")) continue;
      const label = formatNutritionKeyLabel(k);
      if (label !== "Serving Size") entries.push({ label, value: trimmedVal });
    }
    if (entries.length > 0) {
      return {
        entries,
        isEstimated: false,
        servings: getRecipePortions(recipe).servings,
        servingSize: getSourceServingSize(recipe) || getRecipePortions(recipe).servingSize
      };
    }
  }

  return null;
}

export function getNutritionStatus(nutrition: Pick<ResolvedRecipeNutrition, "isEstimated" | "coveragePercent">): string {
  if (!nutrition.isEstimated) return "Per serving, as supplied with the recipe";
  if (nutrition.coveragePercent === 100) return "Estimated per serving using all ingredients";
  return "Partial estimate per serving (" + nutrition.coveragePercent + "% of ingredients accounted for)";
}

export function resolveEstimatedNutrition(est: RecipeNutritionEstimate): ResolvedRecipeNutrition | null {
  if (est.matchedCount === 0) return null;
  return {
    isEstimated: true,
    servings: est.servings,
    servingSize: est.servingSize,
    coveragePercent: est.coveragePercent,
    assumptions: est.assumptions,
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

/** Prefers source nutrition and estimates from measured ingredients when absent. */
export function resolveRecipeNutrition(
  recipe: Recipe,
  userIngredients: DictionaryIngredient[] = []
): ResolvedRecipeNutrition | null {
  return resolveSuppliedNutrition(recipe) ?? resolveEstimatedNutrition(calculateRecipeNutrition(recipe, 1, userIngredients));
}
