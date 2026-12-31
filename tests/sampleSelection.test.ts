import { describe, it, expect } from "vitest";
import { selectSampleRecipeIds } from "../src/domain/recipe/sampleSelection";
import { SAMPLE_RECIPES } from "../src/data/sampleRecipes";
import type { Recipe } from "../src/domain/recipe/types";

function makeCustomRecipe(id: string, title: string, deletedAt?: string): Recipe {
  return {
    id,
    title,
    servings: 4,
    ingredientGroups: [],
    directionGroups: [],
    cookLog: [],
    courses: [],
    categories: [],
    collectionIds: [],
    tags: [],
    rating: 0,
    favorite: false,
    photoIds: [],
    deletedAt,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    schemaVersion: 1
  };
}

describe("selectSampleRecipeIds", (): void => {
  it("returns empty array for an empty library", (): void => {
    expect(selectSampleRecipeIds([], SAMPLE_RECIPES)).toEqual([]);
  });

  it("returns all 20 sample ids when all samples are present", (): void => {
    const selected = selectSampleRecipeIds(SAMPLE_RECIPES, SAMPLE_RECIPES);
    expect(selected).toHaveLength(20);
  });

  it("never selects a user recipe", (): void => {
    const userRecipe = makeCustomRecipe("user-recipe-1", "Grandma Soup");
    expect(selectSampleRecipeIds([userRecipe], SAMPLE_RECIPES)).toEqual([]);
  });

  it("skips sample recipes already in trash", (): void => {
    const trashedSample: Recipe = { ...SAMPLE_RECIPES[0], deletedAt: "2026-12-08T00:00:00Z" };
    const selected = selectSampleRecipeIds([trashedSample, SAMPLE_RECIPES[1]], SAMPLE_RECIPES);
    expect(selected).toEqual([SAMPLE_RECIPES[1].id]);
  });

  it("does not select a user recipe sharing a sample title with a different id", (): void => {
    const userClone = makeCustomRecipe("custom-id-1", SAMPLE_RECIPES[0].title);
    expect(selectSampleRecipeIds([userClone], SAMPLE_RECIPES)).toEqual([]);
  });
});
