export interface RecipeDisplayPreferences {
  showPhoto: boolean;
  showNutrition: boolean;
}

export const RECIPE_DISPLAY_KEY = "orb_recipe_display";

export function readRecipeDisplayPreferences(storage: Pick<Storage, "getItem">): RecipeDisplayPreferences {
  const defaults = { showPhoto: true, showNutrition: true };
  try {
    const stored: Partial<RecipeDisplayPreferences> | null = JSON.parse(storage.getItem(RECIPE_DISPLAY_KEY) ?? "null");
    return {
      showPhoto: typeof stored?.showPhoto === "boolean" ? stored.showPhoto : defaults.showPhoto,
      showNutrition: typeof stored?.showNutrition === "boolean" ? stored.showNutrition : defaults.showNutrition
    };
  } catch {
    return defaults;
  }
}
