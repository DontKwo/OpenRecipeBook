import type { Recipe } from "./types";

export function selectSampleRecipeIds(stored: Recipe[], samples: Recipe[]): string[] {
  const sampleIds = new Set<string>(samples.map((sample: Recipe): string => sample.id));
  return stored
    .filter((recipe: Recipe): boolean => sampleIds.has(recipe.id) && !recipe.deletedAt)
    .map((recipe: Recipe): string => recipe.id);
}
