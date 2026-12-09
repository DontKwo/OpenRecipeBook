import { describe, it, expect } from "vitest";
import { extractRecipesFromHtml } from "../src/domain/import/jsonld";
import { sanitizeText } from "../src/domain/recipe/sanitizeText";

describe("Bookmarklet JSON-LD payload parsing", (): void => {
  it("extracts a standard Recipe JSON-LD script block", (): void => {
    const html = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Recipe","name":"Test Soup","recipeIngredient":["2 cups water","1 onion"],"recipeInstructions":[{"@type":"HowToStep","text":"Boil."}]}</script>';
    const recipes = extractRecipesFromHtml(html);
    expect(recipes).toHaveLength(1);
    expect(recipes[0].title).toBe("Test Soup");
    const ingredients = recipes[0].ingredientGroups.flatMap((group) => group.items);
    const steps = recipes[0].directionGroups.flatMap((group) => group.steps);
    expect(ingredients).toHaveLength(2);
    expect(steps).toHaveLength(1);
  });

  it("returns empty array for empty string", (): void => {
    expect(extractRecipesFromHtml("")).toEqual([]);
  });

  it("ignores invalid JSON without throwing", (): void => {
    const broken = '<script type="application/ld+json">{bad json</script>';
    expect(extractRecipesFromHtml(broken)).toEqual([]);
  });

  it("extracts multiple Recipe script blocks", (): void => {
    const blockA = '<script type="application/ld+json">{"@type":"Recipe","name":"Soup One","recipeIngredient":["1 cup broth"],"recipeInstructions":["Simmer."]}</script>';
    const blockB = '<script type="application/ld+json">{"@type":"Recipe","name":"Soup Two","recipeIngredient":["2 cups water"],"recipeInstructions":["Boil."]}</script>';
    const recipes = extractRecipesFromHtml(`${blockA}\n${blockB}`);
    expect(recipes).toHaveLength(2);
    expect(recipes.map((recipe) => recipe.title)).toEqual(["Soup One", "Soup Two"]);
  });

  it("keeps HTML markup in titles inert through sanitizeText", (): void => {
    const hostilePayload = '<script type="application/ld+json">{"@type":"Recipe","name":"<img src=x onerror=alert(1)>Soup","recipeIngredient":["1 cup water"],"recipeInstructions":["Stir."]}</script>';
    const recipes = extractRecipesFromHtml(hostilePayload);
    expect(recipes).toHaveLength(1);
    const title = recipes[0].title || "";
    expect(title).toBe(sanitizeText(title));
    expect(title).not.toMatch(/<script/i);
  });
});
