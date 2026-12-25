import { getSamplePortion } from "../nutrition/samplePortions";
import type { Recipe } from "./types";

export function getSourceServingSize(recipe: Recipe): string | undefined {
  for (const [key, value] of Object.entries(recipe.nutrition ?? {})) {
    if (key.toLowerCase().replace(/[^a-z]/g, "") === "servingsize" && String(value ?? "").trim()) {
      return String(value).trim();
    }
  }
  return undefined;
}

export function getRecipePortions(recipe: Recipe, multiplier: number = 1): { servings: number; yieldLabel: string; servingSize: string } {
  const base = Math.max(1, recipe.servings || 1);
  const servings = Math.max(0.01, Math.round(base * multiplier * 100) / 100);
  const label = recipe.servingsLabel?.trim() || "servings";
  const unit = ({ bars: "bar", rolls: "roll", balls: "ball", slices: "slice", cookies: "cookie", muffins: "muffin",
    pieces: "piece", pancakes: "pancake", waffles: "waffle", tacos: "taco", portions: "portion" } as Record<string, string>)[label.toLowerCase()];
  const sample = getSamplePortion(recipe);
  const servingSize = recipe.servingSize?.trim() || getSourceServingSize(recipe)
    || (sample?.servings === base ? sample.size : undefined)
    || (unit ? "1 " + unit : base === 1 ? "Whole recipe" : "1/" + base + " of the recipe");
  const yieldUnit = /^(serving|servings)$/i.test(label) ? (servings === 1 ? "serving" : "servings")
    : (servings === 1 ? unit || label : label);
  return { servings, yieldLabel: servings + " " + yieldUnit, servingSize };
}
