import { describe, it, expect } from "vitest";
import type { DictionaryIngredient } from "../src/domain/recipe/types";
import {
  mergeUserIngredients,
  parseImportedIngredientsJson,
  serializeUserIngredientsJson
} from "../src/domain/ingredients/ingredientInterop";

describe("Custom Ingredients Export & Import Interop", (): void => {
  it("serializes and parses array exports cleanly", (): void => {
    const items: DictionaryIngredient[] = [
      {
        id: "ing-oat-milk",
        name: "oat milk",
        aliases: ["oatmilk", "barista oat"],
        aisle: "Dairy",
        unitFamily: "volume",
        gramsPerMl: 1.03,
        user: true
      }
    ];

    const json = serializeUserIngredientsJson(items);
    const parsed = parseImportedIngredientsJson(json);
    expect(parsed.ok).toBe(true);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].name).toBe("oat milk");
    expect(parsed.items[0].aliases).toEqual(["oatmilk", "barista oat"]);
    expect(parsed.items[0].gramsPerMl).toBeCloseTo(1.03, 4);
  });

  it("parses wrapped ingredient objects and rejects malformed inputs cleanly", (): void => {
    const wrapped = JSON.stringify({
      ingredients: [
        { name: "Yuzu Juice", aliases: "yuzu, citrus", aisle: "Produce", unitFamily: "volume", gramsPerMl: "1.02" },
        { bad: true }
      ]
    });
    const okRes = parseImportedIngredientsJson(wrapped);
    expect(okRes.ok).toBe(true);
    expect(okRes.skippedCount).toBe(1);
    expect(okRes.items[0].name).toBe("yuzu juice");
    expect(okRes.items[0].aliases).toEqual(["yuzu", "citrus"]);

    const badJson = parseImportedIngredientsJson("{not valid json");
    expect(badJson.ok).toBe(false);
    expect(badJson.error).toContain("Invalid JSON");

    const wrongShape = parseImportedIngredientsJson(JSON.stringify({ hello: "world" }));
    expect(wrongShape.ok).toBe(false);
  });

  it("merges imported ingredients without creating name duplicates", (): void => {
    const existing: DictionaryIngredient[] = [
      { id: "id-1", name: "tahini", aliases: ["sesame paste"], aisle: "Pantry", unitFamily: "volume", user: true }
    ];
    const incoming: DictionaryIngredient[] = [
      { id: "other-id", name: "Tahini", aliases: ["roasted sesame paste"], aisle: "Oils", unitFamily: "volume", user: true },
      { id: "id-2", name: "miso paste", aliases: ["white miso"], aisle: "Refrigerated", unitFamily: "weight", user: true }
    ];

    const merged = mergeUserIngredients(existing, incoming);
    expect(merged.updatedCount).toBe(1);
    expect(merged.addedCount).toBe(1);
    expect(merged.merged).toHaveLength(2);
    expect(merged.merged.find((item): boolean => item.id === "id-1")?.aisle).toBe("Oils");
    expect(merged.merged.find((item): boolean => item.name === "miso paste")).toBeDefined();
  });
});
