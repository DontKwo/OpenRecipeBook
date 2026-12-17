import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  parseMealieRecipesZip,
  parseNextcloudCookbookJson,
  parseTandoorRecipesJson
} from "../src/domain/import/serverExports";

describe("self-hosted recipe server importers", (): void => {
  it("imports a Mealie multi-recipe zip and ignores unrelated JSON", (): void => {
    const archive = zipSync({
      "recipes/apple-pie/recipe.json": strToU8(JSON.stringify({
        name: "Apple Pie",
        recipeServings: 8,
        prepTime: "PT20M",
        performTime: "PT45M",
        recipeIngredient: [
          { quantity: 3, unit: { name: "cups" }, food: { name: "apples" } },
          { note: "1 sheet pastry" }
        ],
        recipeInstructions: [{ text: "Fill the pastry." }, { text: "Bake until golden." }],
        tags: [{ name: "Dessert" }]
      })),
      "recipes/soup/recipe.json": strToU8(JSON.stringify({
        name: "Tomato Soup",
        recipe_ingredient: ["4 tomatoes", "1 onion"],
        recipe_instructions: [{ instruction: "Simmer for 20 minutes." }]
      })),
      "manifest.json": strToU8(JSON.stringify({ version: 1 }))
    });

    const recipes = parseMealieRecipesZip(archive);
    expect(recipes.map((recipe) => recipe.title)).toEqual(["Apple Pie", "Tomato Soup"]);
    expect(recipes[0].ingredientGroups[0].items.map((item) => item.raw)).toEqual([
      "3 cups apples",
      "1 sheet pastry"
    ]);
    expect(recipes[0].directionGroups[0].steps).toHaveLength(2);
    expect(recipes[0].prepMinutes).toBe(20);
    expect(recipes[0].cookMinutes).toBe(45);
  });

  it("imports Tandoor step ingredients and directions", (): void => {
    const recipes = parseTandoorRecipesJson({
      recipes: [{
        name: "Dal",
        servings: 4,
        working_time: 15,
        waiting_time: 30,
        steps: [{
          instruction: "Simmer until tender.",
          ingredients: [
            { amount: 1, unit: { name: "cup" }, food: { name: "lentils" } },
            { note: "salt to taste" }
          ]
        }],
        keywords: [{ name: "Indian" }]
      }]
    });

    expect(recipes).toHaveLength(1);
    expect(recipes[0].title).toBe("Dal");
    expect(recipes[0].prepMinutes).toBe(15);
    expect(recipes[0].cookMinutes).toBe(30);
    expect(recipes[0].ingredientGroups[0].items.map((item) => item.raw)).toEqual([
      "1 cup lentils",
      "salt to taste"
    ]);
    expect(recipes[0].directionGroups[0].steps[0].text).toBe("Simmer until tender.");
  });

  it("imports Nextcloud Cookbook schema.org JSON", (): void => {
    const recipes = parseNextcloudCookbookJson({
      "@context": "https://schema.org",
      "@type": "Recipe",
      name: "Flatbread",
      recipeYield: "Makes 6",
      recipeIngredient: ["2 cups flour", "1 cup water"],
      recipeInstructions: [{ "@type": "HowToStep", text: "Mix and cook." }]
    });

    expect(recipes).toHaveLength(1);
    expect(recipes[0].title).toBe("Flatbread");
    expect(recipes[0].servings).toBe(6);
    expect(recipes[0].ingredientGroups[0].items).toHaveLength(2);
  });
});
