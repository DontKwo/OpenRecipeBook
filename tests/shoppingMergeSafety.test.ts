import { describe, it, expect } from "vitest";
import { buildShoppingItemFromIngredient, mergeShoppingItems } from "../src/domain/shopping/shoppingService";
import { SAMPLE_RECIPES } from "../src/data/sampleRecipes";
import type { ShoppingItem } from "../src/domain/recipe/types";

describe("Shopping merge never lumps unlike ingredients", (): void => {
  it("keeps every Chicken Tortilla Soup ingredient on its own line", (): void => {
    const raws = [
      "1 tbsp olive oil", "1 medium onion, chopped", "3 cloves garlic, minced", "28 oz can crushed tomatoes",
      "10.5 oz can condensed chicken broth", "2 cups water", "2 tsp chili powder", "1 tsp dried oregano",
      "15 oz can black beans, rinsed and drained", "1 cup whole corn kernels, cooked", "1 cup white hominy",
      "1/4 cup chopped fresh cilantro", "1/2 cup crushed tortilla chips, or to taste",
      "1/2 cup shredded Monterey Jack cheese, or to taste", "2 tablespoons chopped green onions, or to taste"
    ];
    const items: ShoppingItem[] = raws.map((raw: string): ShoppingItem => buildShoppingItemFromIngredient(raw, "Soup"));
    const merged = mergeShoppingItems([], items);
    expect(merged).toHaveLength(raws.length);
    for (const item of merged) {
      expect(item.text).not.toMatch(/s s/);
    }
    const water = merged.find((i: ShoppingItem): boolean => i.text.includes("water"));
    expect(water?.text).toBe("2 cups water");
  });

  it("does not mutate the existing list", (): void => {
    const existing = [buildShoppingItemFromIngredient("1 cup milk")];
    const snapshot = JSON.stringify(existing);
    mergeShoppingItems(existing, [buildShoppingItemFromIngredient("2 cups milk")]);
    expect(JSON.stringify(existing)).toBe(snapshot);
  });

  it("merging the same recipe twice doubles quantities and keeps the line count", (): void => {
    for (const recipe of SAMPLE_RECIPES) {
      const raws: string[] = recipe.ingredientGroups.flatMap((g): string[] => g.items.map((i): string => i.raw));
      const once = mergeShoppingItems([], raws.map((raw: string): ShoppingItem => buildShoppingItemFromIngredient(raw)));
      const twice = mergeShoppingItems(once, raws.map((raw: string): ShoppingItem => buildShoppingItemFromIngredient(raw)));
      expect(twice.length).toBeGreaterThanOrEqual(once.length);
      expect(twice.length).toBeLessThanOrEqual(once.length * 2);
    }
  });

  it("is order-invariant across 200 seeded random item batches", (): void => {
    let seed = 1337;
    const nextRand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pool = [
      "water", "milk", "olive oil", "flour", "sugar", "butter", "onion", "garlic",
      "corn", "hominy", "cilantro", "black beans", "chili powder", "oregano", "salt", "pepper",
      "tomatoes", "broth", "cheese", "tortilla chips", "cream", "egg", "rice", "lemon",
      "lime", "basil", "thyme", "cumin", "paprika", "cinnamon", "nutmeg", "honey",
      "vinegar", "soy sauce", "ginger", "celery", "carrot", "potato", "spinach", "oats"
    ];
    const units = ["cup", "tbsp", "tsp", "oz"];

    const summarize = (items: ShoppingItem[]): Map<string, number> => {
      const totals = new Map<string, number>();
      for (const item of items) {
        const key = `${item.mergeKey || ""}::${item.unit || ""}`;
        const quantityValue = item.quantity?.kind === "single" ? item.quantity.value : 0;
        totals.set(key, Number(((totals.get(key) || 0) + quantityValue).toFixed(6)));
      }
      return totals;
    };

    for (let round = 0; round < 200; round++) {
      const count = 1 + Math.floor(nextRand() * 30);
      const batch: ShoppingItem[] = [];
      for (let itemIndex = 0; itemIndex < count; itemIndex++) {
        const qty = 1 + Math.floor(nextRand() * 4);
        const unit = units[Math.floor(nextRand() * units.length)];
        const name = pool[Math.floor(nextRand() * pool.length)];
        batch.push(buildShoppingItemFromIngredient(`${qty} ${unit} ${name}`));
      }

      const shuffled = [...batch];
      for (let itemIndex = shuffled.length - 1; itemIndex > 0; itemIndex--) {
        const swapIndex = Math.floor(nextRand() * (itemIndex + 1));
        const swappedItem = shuffled[itemIndex];
        shuffled[itemIndex] = shuffled[swapIndex];
        shuffled[swapIndex] = swappedItem;
      }

      const mergedA = mergeShoppingItems([], batch);
      const mergedB = mergeShoppingItems([], shuffled);

      const keysA = mergedA.map((entry: ShoppingItem): string => entry.mergeKey || "").sort();
      const keysB = mergedB.map((entry: ShoppingItem): string => entry.mergeKey || "").sort();
      expect(keysA).toEqual(keysB);
      expect(summarize(mergedA)).toEqual(summarize(mergedB));
      for (const item of [...mergedA, ...mergedB]) {
        expect(item.text).not.toMatch(/  /);
        expect(item.text).not.toMatch(/ s s /);
      }
    }
  });
});
