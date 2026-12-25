import type { Recipe, Step, Ingredient, IngredientGroup, DirectionGroup } from "./types";
import { parseIngredient } from "../scaling/parseIngredient";
import { sanitizeText, sanitizeHeading } from "./sanitizeText";

export function cleanTrackingUrl(sourceUrl?: string): string | undefined {
  if (!sourceUrl) {
    return undefined;
  }
  try {
    const urlObject = new URL(sourceUrl);
    const trackingParams = [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
      "ref",
      "source"
    ];
    for (const parameterName of trackingParams) {
      urlObject.searchParams.delete(parameterName);
    }
    return urlObject.toString();
  } catch {
    return sourceUrl.trim();
  }
}

export function cleanStepText(text: string): string {
  let cleaned = sanitizeText(text);
  // Strip leading numbering: "1.", "1)", "Step 1:", "Step 1 -", "1 - "
  cleaned = cleaned.replace(/^(?:step\s+)?\d+[\.\:\-\)]\s*/i, "");
  // Strip bullet symbols at start, but preserve markdown bold (**)
  cleaned = cleaned.replace(/^(?:[\-\u2022]|\*(?!\*))\s+/, "");
  return cleaned.trim();
}

export function formatTimeMinutes(minutes?: number): string {
  if (!minutes || minutes <= 0) {
    return "";
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours > 0 && remainingMinutes > 0) {
    return `${hours} hr ${remainingMinutes} min`;
  }
  if (hours > 0) {
    return `${hours} hr`;
  }
  return `${remainingMinutes} min`;
}

export function normalizeIngredient(sourceItem: Ingredient, fallbackId: string): Ingredient {
  const sanitizedRaw = sanitizeText(sourceItem.raw);
  const id = sourceItem.id || fallbackId;
  const parsed = parseIngredient(sanitizedRaw, id);

  return {
    ...parsed.ingredient,
    ingredientId: sourceItem.ingredientId || parsed.ingredient.ingredientId,
    note: sourceItem.note || parsed.ingredient.note,
    scalable: sourceItem.scalable !== undefined ? sourceItem.scalable : parsed.ingredient.scalable
  };
}

export function normalizeRecipe(sourceRecipe: Recipe): Recipe {
  const combinedMinutes = (sourceRecipe.prepMinutes || 0) + (sourceRecipe.cookMinutes || 0);
  const derivedTotal = sourceRecipe.totalMinutes || combinedMinutes || undefined;

  const normalizedIngredientGroups: IngredientGroup[] = sourceRecipe.ingredientGroups.map(
    (group: IngredientGroup): IngredientGroup => {
      const items: Ingredient[] = group.items
        .map((item: Ingredient, index: number): Ingredient => {
          return normalizeIngredient(item, `ing-${index + 1}`);
        })
        .filter((item: Ingredient): boolean => item.raw.trim().length > 0);

      return {
        heading: sanitizeHeading(group.heading),
        items
      };
    }
  );

  const normalizedDirectionGroups: DirectionGroup[] = sourceRecipe.directionGroups.map(
    (group: DirectionGroup): DirectionGroup => {
      const steps: Step[] = group.steps
        .map((step: Step, index: number): Step => {
          const cleanedText = cleanStepText(step.text);
          return {
            id: step.id || `step-${index + 1}`,
            text: cleanedText,
            photoId: step.photoId,
            timers: step.timers,
            note: step.note ? sanitizeText(step.note) : undefined
          };
        })
        .filter((step: Step): boolean => step.text.length > 0);

      return {
        heading: sanitizeHeading(group.heading),
        steps
      };
    }
  );

  return {
    ...sourceRecipe,
    title: sourceRecipe.title.trim(),
    description: sourceRecipe.description ? sanitizeText(sourceRecipe.description) : undefined,
    sourceUrl: cleanTrackingUrl(sourceRecipe.sourceUrl),
    sourceName: sourceRecipe.sourceName ? sourceRecipe.sourceName.trim() : undefined,
    servings: Math.max(1, sourceRecipe.servings || 4),
    servingsLabel: sourceRecipe.servingsLabel ? sourceRecipe.servingsLabel.trim() : "servings",
    servingSize: typeof sourceRecipe.servingSize === "string" ? sanitizeText(sourceRecipe.servingSize).trim() || undefined : undefined,
    totalMinutes: derivedTotal,
    ingredientGroups: normalizedIngredientGroups,
    directionGroups: normalizedDirectionGroups,
    notes: sourceRecipe.notes ? sanitizeText(sourceRecipe.notes) : undefined,
    courses: sourceRecipe.courses.map((course: string): string => course.trim()).filter(Boolean),
    categories: sourceRecipe.categories.map((category: string): string => category.trim()).filter(Boolean),
    tags: sourceRecipe.tags.map((tag: string): string => tag.trim()).filter(Boolean),
    updatedAt: sourceRecipe.updatedAt || new Date().toISOString()
  };
}
