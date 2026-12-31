import { describe, it, expect } from "vitest";
import { slugifyRecipeTitle } from "../src/domain/storage/recipeStorageService";

describe("slugifyRecipeTitle", (): void => {
  const cases: Array<[string, string, string]> = [
    ["folds accented Latin characters", "Crème brûlée", "creme-brulee"],
    ["folds tilde characters", "Jalapeño Poppers", "jalapeno-poppers"],
    ["preserves CJK characters in filenames", "日本", "日本"],
    ["preserves Cyrillic characters in filenames", "Борщ Soup", "борщ-soup"],
    ["falls back to recipe for punctuation only", "!!!", "recipe"],
    ["falls back to recipe for empty string", "", "recipe"],
    ["replaces path and reserved characters", "a/b\\c:d*e?", "a-b-c-d-e"],
    ["trims surrounding dashes and spaces", "  --Soup--  ", "soup"]
  ];

  for (const [label, inputTitle, expectedSlug] of cases) {
    it(label, (): void => {
      expect(slugifyRecipeTitle(inputTitle)).toBe(expectedSlug);
    });
  }

  it("caps slug length at 48 characters", (): void => {
    const longTitle = "spicy-roasted-garlic-herb-potatoes-".repeat(6);
    expect(longTitle.length).toBeGreaterThanOrEqual(200);
    expect(slugifyRecipeTitle(longTitle).length).toBeLessThanOrEqual(48);
  });
});
