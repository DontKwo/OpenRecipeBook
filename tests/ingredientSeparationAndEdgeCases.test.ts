import { describe, it, expect } from "vitest";
import { computeIngredientTotals } from "../src/domain/ingredients/totals";
import { BUILT_IN_INGREDIENTS } from "../src/data/defaultIngredients";
import { SAMPLE_RECIPES } from "../src/data/sampleRecipes";
import type { Recipe, DictionaryIngredient } from "../src/domain/recipe/types";

function createMockRecipe(title: string, rawIngredients: string[]): Recipe {
  return {
    id: `rec-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title,
    servings: 4,
    ingredientGroups: [
      {
        items: rawIngredients.map((raw: string, index: number) => ({
          id: `ing-${index + 1}`,
          raw,
          scalable: true
        }))
      }
    ],
    directionGroups: [],
    cookLog: [],
    courses: [],
    categories: [],
    collectionIds: [],
    tags: [],
    rating: 0,
    favorite: false,
    photoIds: [],
    createdAt: "2026-11-20T00:00:00Z",
    updatedAt: "2026-11-20T00:00:00Z",
    schemaVersion: 1
  };
}

describe("Ingredient Separation & Anti-Lumping Suite", (): void => {
  it("keeps 1 lb hot sausage and 1 lb sage sausage separate in Bisquick Sausage Balls recipe", (): void => {
    const bisquickRecipe = SAMPLE_RECIPES.find((r) => r.id === "recipe-bisquick-sausage-balls");
    expect(bisquickRecipe).toBeDefined();

    const result = computeIngredientTotals(
      [{ recipe: bisquickRecipe!, multiplier: 1 }],
      BUILT_IN_INGREDIENTS
    );

    const hotSausage = result.items.find(
      (item) => item.displayName.toLowerCase().includes("hot sausage") || item.displayName.toLowerCase() === "hot sausage"
    );
    const sageSausage = result.items.find(
      (item) => item.displayName.toLowerCase().includes("sage sausage") || item.displayName.toLowerCase() === "sage sausage"
    );

    expect(hotSausage).toBeDefined();
    expect(sageSausage).toBeDefined();

    // Must be distinct items
    expect(hotSausage?.displayName).not.toBe(sageSausage?.displayName);
    expect(hotSausage?.totalDisplay).toContain("1 lb");
    expect(sageSausage?.totalDisplay).toContain("1 lb");

    // Must NOT have a combined "2 lbs sausage" entry
    const genericSausage = result.items.find((item) => item.displayName.toLowerCase() === "sausage");
    expect(genericSausage).toBeUndefined();
  });

  it("combines identical hot sausages but keeps sage sausage separate across recipes", (): void => {
    const recipeA = createMockRecipe("Sausage Dip A", ["1 lb hot sausage", "1 cup cheddar cheese"]);
    const recipeB = createMockRecipe("Sausage Stuffing", ["1 lb sage sausage", "2 cups breadcrumbs"]);
    const recipeC = createMockRecipe("Sausage Dip B", ["1 lb hot sausage", "1/2 cup sour cream"]);

    const result = computeIngredientTotals(
      [
        { recipe: recipeA, multiplier: 1 },
        { recipe: recipeB, multiplier: 1 },
        { recipe: recipeC, multiplier: 1 }
      ],
      BUILT_IN_INGREDIENTS
    );

    const hotItems = result.items.filter((item) => item.displayName.toLowerCase().includes("hot sausage"));
    const sageItems = result.items.filter((item) => item.displayName.toLowerCase().includes("sage sausage"));

    expect(hotItems).toHaveLength(1);
    expect(hotItems[0].totalDisplay).toContain("2 lb");
    expect(sageItems).toHaveLength(1);
    expect(sageItems[0].totalDisplay).toContain("1 lb");
  });

  describe("Exhaustive Sausage Variety Matrix (Pairwise Separation)", (): void => {
    const SAUSAGE_VARIETIES = [
      "hot sausage",
      "sage sausage",
      "mild sausage",
      "breakfast sausage",
      "sweet Italian sausage",
      "hot Italian sausage",
      "Italian sausage",
      "smoked sausage",
      "andouille sausage",
      "Mexican chorizo",
      "kielbasa",
      "bratwurst",
      "turkey sausage",
      "chicken sausage",
      "beef sausage"
    ];

    for (let i = 0; i < SAUSAGE_VARIETIES.length; i++) {
      for (let j = i + 1; j < SAUSAGE_VARIETIES.length; j++) {
        const sausage1 = SAUSAGE_VARIETIES[i];
        const sausage2 = SAUSAGE_VARIETIES[j];

        it(`never combines "${sausage1}" and "${sausage2}" into a single total`, (): void => {
          const recipe1 = createMockRecipe("Dish 1", [`1 lb ${sausage1}`]);
          const recipe2 = createMockRecipe("Dish 2", [`1 lb ${sausage2}`]);

          const result = computeIngredientTotals(
            [
              { recipe: recipe1, multiplier: 1 },
              { recipe: recipe2, multiplier: 1 }
            ],
            BUILT_IN_INGREDIENTS
          );

          // Must produce exactly 2 distinct total items
          expect(result.items).toHaveLength(2);
          expect(result.items[0].displayName.toLowerCase()).not.toEqual(
            result.items[1].displayName.toLowerCase()
          );
          expect(result.items[0].totalDisplay).toContain("1 lb");
          expect(result.items[1].totalDisplay).toContain("1 lb");
        });
      }
    }
  });

  describe("Exhaustive Cheese Variety Separation", (): void => {
    const CHEESE_VARIETIES = [
      "cheddar cheese",
      "mozzarella cheese",
      "parmesan cheese",
      "cream cheese",
      "feta cheese",
      "blue cheese",
      "swiss cheese",
      "gouda cheese",
      "goat cheese",
      "provolone cheese",
      "ricotta cheese"
    ];

    for (let i = 0; i < CHEESE_VARIETIES.length; i++) {
      for (let j = i + 1; j < CHEESE_VARIETIES.length; j++) {
        const cheese1 = CHEESE_VARIETIES[i];
        const cheese2 = CHEESE_VARIETIES[j];

        it(`never combines "${cheese1}" and "${cheese2}"`, (): void => {
          const recipe1 = createMockRecipe("Dish 1", [`1 cup ${cheese1}`]);
          const recipe2 = createMockRecipe("Dish 2", [`1 cup ${cheese2}`]);

          const result = computeIngredientTotals(
            [
              { recipe: recipe1, multiplier: 1 },
              { recipe: recipe2, multiplier: 1 }
            ],
            BUILT_IN_INGREDIENTS
          );

          expect(result.items).toHaveLength(2);
          expect(result.items[0].displayName.toLowerCase()).not.toEqual(
            result.items[1].displayName.toLowerCase()
          );
        });
      }
    }
  });

  describe("Exhaustive Flour Variety Separation", (): void => {
    const FLOUR_VARIETIES = [
      "all-purpose flour",
      "bread flour",
      "cake flour",
      "whole wheat flour",
      "almond flour",
      "coconut flour",
      "self-rising flour",
      "oat flour"
    ];

    for (let i = 0; i < FLOUR_VARIETIES.length; i++) {
      for (let j = i + 1; j < FLOUR_VARIETIES.length; j++) {
        const flour1 = FLOUR_VARIETIES[i];
        const flour2 = FLOUR_VARIETIES[j];

        it(`never combines "${flour1}" and "${flour2}"`, (): void => {
          const recipe1 = createMockRecipe("Bake 1", [`1 cup ${flour1}`]);
          const recipe2 = createMockRecipe("Bake 2", [`1 cup ${flour2}`]);

          const result = computeIngredientTotals(
            [
              { recipe: recipe1, multiplier: 1 },
              { recipe: recipe2, multiplier: 1 }
            ],
            BUILT_IN_INGREDIENTS
          );

          expect(result.items).toHaveLength(2);
          expect(result.items[0].displayName.toLowerCase()).not.toEqual(
            result.items[1].displayName.toLowerCase()
          );
        });
      }
    }
  });

  describe("Exhaustive Sugar Variety Separation", (): void => {
    const SUGAR_VARIETIES = [
      "granulated sugar",
      "brown sugar",
      "powdered sugar",
      "raw sugar",
      "coconut sugar"
    ];

    for (let i = 0; i < SUGAR_VARIETIES.length; i++) {
      for (let j = i + 1; j < SUGAR_VARIETIES.length; j++) {
        const sugar1 = SUGAR_VARIETIES[i];
        const sugar2 = SUGAR_VARIETIES[j];

        it(`never combines "${sugar1}" and "${sugar2}"`, (): void => {
          const recipe1 = createMockRecipe("Sweet 1", [`1 cup ${sugar1}`]);
          const recipe2 = createMockRecipe("Sweet 2", [`1 cup ${sugar2}`]);

          const result = computeIngredientTotals(
            [
              { recipe: recipe1, multiplier: 1 },
              { recipe: recipe2, multiplier: 1 }
            ],
            BUILT_IN_INGREDIENTS
          );

          expect(result.items).toHaveLength(2);
          expect(result.items[0].displayName.toLowerCase()).not.toEqual(
            result.items[1].displayName.toLowerCase()
          );
        });
      }
    }
  });

  describe("Exhaustive Vinegar Variety Separation", (): void => {
    const VINEGAR_VARIETIES = [
      "apple cider vinegar",
      "white vinegar",
      "balsamic vinegar",
      "red wine vinegar",
      "white wine vinegar",
      "rice vinegar"
    ];

    for (let i = 0; i < VINEGAR_VARIETIES.length; i++) {
      for (let j = i + 1; j < VINEGAR_VARIETIES.length; j++) {
        const v1 = VINEGAR_VARIETIES[i];
        const v2 = VINEGAR_VARIETIES[j];

        it(`never combines "${v1}" and "${v2}"`, (): void => {
          const recipe1 = createMockRecipe("Dress 1", [`2 tbsp ${v1}`]);
          const recipe2 = createMockRecipe("Dress 2", [`2 tbsp ${v2}`]);

          const result = computeIngredientTotals(
            [
              { recipe: recipe1, multiplier: 1 },
              { recipe: recipe2, multiplier: 1 }
            ],
            BUILT_IN_INGREDIENTS
          );

          expect(result.items).toHaveLength(2);
          expect(result.items[0].displayName.toLowerCase()).not.toEqual(
            result.items[1].displayName.toLowerCase()
          );
        });
      }
    }
  });

  describe("Exhaustive Oil Variety Separation", (): void => {
    const OIL_VARIETIES = [
      "olive oil",
      "vegetable oil",
      "canola oil",
      "sesame oil",
      "coconut oil",
      "peanut oil",
      "avocado oil"
    ];

    for (let i = 0; i < OIL_VARIETIES.length; i++) {
      for (let j = i + 1; j < OIL_VARIETIES.length; j++) {
        const oil1 = OIL_VARIETIES[i];
        const oil2 = OIL_VARIETIES[j];

        it(`never combines "${oil1}" and "${oil2}"`, (): void => {
          const recipe1 = createMockRecipe("Fry 1", [`2 tbsp ${oil1}`]);
          const recipe2 = createMockRecipe("Fry 2", [`2 tbsp ${oil2}`]);

          const result = computeIngredientTotals(
            [
              { recipe: recipe1, multiplier: 1 },
              { recipe: recipe2, multiplier: 1 }
            ],
            BUILT_IN_INGREDIENTS
          );

          expect(result.items).toHaveLength(2);
          expect(result.items[0].displayName.toLowerCase()).not.toEqual(
            result.items[1].displayName.toLowerCase()
          );
        });
      }
    }
  });

  describe("Exhaustive Pepper & Spice Separation", (): void => {
    const PEPPER_VARIETIES = [
      "black pepper",
      "white pepper",
      "cayenne pepper",
      "red pepper flakes",
      "bell pepper",
      "chili powder"
    ];

    for (let i = 0; i < PEPPER_VARIETIES.length; i++) {
      for (let j = i + 1; j < PEPPER_VARIETIES.length; j++) {
        const p1 = PEPPER_VARIETIES[i];
        const p2 = PEPPER_VARIETIES[j];

        it(`never combines "${p1}" and "${p2}"`, (): void => {
          const recipe1 = createMockRecipe("Spice 1", [`1 tsp ${p1}`]);
          const recipe2 = createMockRecipe("Spice 2", [`1 tsp ${p2}`]);

          const result = computeIngredientTotals(
            [
              { recipe: recipe1, multiplier: 1 },
              { recipe: recipe2, multiplier: 1 }
            ],
            BUILT_IN_INGREDIENTS
          );

          expect(result.items).toHaveLength(2);
          expect(result.items[0].displayName.toLowerCase()).not.toEqual(
            result.items[1].displayName.toLowerCase()
          );
        });
      }
    }
  });

  describe("User Custom Ingredients Invariant Protection", (): void => {
    it("preserves custom user ingredient and never collapses it into generic built-in", (): void => {
      const customUserIngredients: DictionaryIngredient[] = [
        {
          id: "user-ing-hot-sausage",
          name: "artisanal hot sausage",
          aliases: ["hot sausage"],
          aisle: "Specialty Meats",
          unitFamily: "weight",
          user: true
        },
        {
          id: "user-ing-sage-sausage",
          name: "farmhouse sage sausage",
          aliases: ["sage sausage"],
          aisle: "Specialty Meats",
          unitFamily: "weight",
          user: true
        }
      ];

      const mergedDict = [...customUserIngredients, ...BUILT_IN_INGREDIENTS];

      const recipe1 = createMockRecipe("Dip 1", ["1 lb hot sausage"]);
      const recipe2 = createMockRecipe("Dip 2", ["1 lb sage sausage"]);

      const result = computeIngredientTotals(
        [
          { recipe: recipe1, multiplier: 1 },
          { recipe: recipe2, multiplier: 1 }
        ],
        mergedDict
      );

      expect(result.items).toHaveLength(2);
      expect(result.items.some((i) => i.displayName === "artisanal hot sausage")).toBe(true);
      expect(result.items.some((i) => i.displayName === "farmhouse sage sausage")).toBe(true);
      expect(result.items.every((i) => i.aisle === "Specialty Meats")).toBe(true);
    });

    it("gives user-created ingredient top priority over built-in ingredient of the same name", (): void => {
      const userCustomSausage: DictionaryIngredient[] = [
        {
          id: "user-ing-custom-sausage",
          name: "hot sausage",
          aliases: ["spicy sausage"],
          aisle: "Local Butcher",
          unitFamily: "weight",
          user: true
        }
      ];

      const mergedDict = [...userCustomSausage, ...BUILT_IN_INGREDIENTS];
      const recipe = createMockRecipe("Breakfast", ["2 lbs hot sausage"]);

      const result = computeIngredientTotals([{ recipe, multiplier: 1 }], mergedDict);
      expect(result.items).toHaveLength(1);
      expect(result.items[0].displayName).toBe("hot sausage");
      expect(result.items[0].aisle).toBe("Local Butcher");
      expect(result.items[0].ingredientId).toBe("user-ing-custom-sausage");
    });

    it("allows user to create novel ingredient and keeps it completely isolated", (): void => {
      const userNovel: DictionaryIngredient[] = [
        {
          id: "user-ing-habanero-honey",
          name: "habanero honey sausage",
          aliases: ["sweet heat sausage"],
          aisle: "Specialty Meats",
          unitFamily: "weight",
          user: true
        }
      ];

      const mergedDict = [...userNovel, ...BUILT_IN_INGREDIENTS];
      const recipeA = createMockRecipe("Sliders", ["1 lb habanero honey sausage"]);
      const recipeB = createMockRecipe("Balls", ["1 lb sage sausage"]);
      const recipeC = createMockRecipe("Patties", ["1 lb hot sausage"]);

      const result = computeIngredientTotals(
        [
          { recipe: recipeA, multiplier: 1 },
          { recipe: recipeB, multiplier: 1 },
          { recipe: recipeC, multiplier: 1 }
        ],
        mergedDict
      );

      expect(result.items).toHaveLength(3);
      expect(result.items.map((i) => i.displayName)).toEqual(
        expect.arrayContaining(["habanero honey sausage", "sage sausage", "hot sausage"])
      );
    });

    it("handles novel uncataloged sausage varieties without collapsing into generic sausage", (): void => {
      const recipeA = createMockRecipe("Exotic 1", ["1 lb blueberry venison sausage"]);
      const recipeB = createMockRecipe("Exotic 2", ["1 lb apple cider pork sausage"]);

      const result = computeIngredientTotals(
        [
          { recipe: recipeA, multiplier: 1 },
          { recipe: recipeB, multiplier: 1 }
        ],
        BUILT_IN_INGREDIENTS
      );

      // Even uncataloged varieties must remain separate on their own lines
      expect(result.items).toHaveLength(2);
      expect(result.items.some((i) => i.displayName.toLowerCase().includes("blueberry venison"))).toBe(true);
      expect(result.items.some((i) => i.displayName.toLowerCase().includes("apple cider"))).toBe(true);
    });
  });

  describe("Complex Multi-Recipe Multiplier and Unit Edge Cases", (): void => {
    it("scales fractional quantities accurately while keeping unlike sausages separate", (): void => {
      const recipeA = createMockRecipe("Dish A", ["1 1/2 lbs hot sausage", "3/4 cup cheddar cheese"]);
      const recipeB = createMockRecipe("Dish B", ["2 1/4 lbs sage sausage", "1 1/2 cups mozzarella cheese"]);

      const result = computeIngredientTotals(
        [
          { recipe: recipeA, multiplier: 2 },
          { recipe: recipeB, multiplier: 0.5 }
        ],
        BUILT_IN_INGREDIENTS
      );

      const hot = result.items.find((i) => i.displayName.toLowerCase().includes("hot sausage"));
      const sage = result.items.find((i) => i.displayName.toLowerCase().includes("sage sausage"));
      const cheddar = result.items.find((i) => i.displayName.toLowerCase().includes("cheddar"));
      const mozz = result.items.find((i) => i.displayName.toLowerCase().includes("mozzarella"));

      expect(hot?.totalDisplay).toContain("3 lb");
      expect(sage?.totalDisplay).toContain("1 ⅛ lb");
      expect(cheddar?.totalDisplay).toContain("1 ½ cups");
      expect(mozz?.totalDisplay).toContain("¾ cup");
    });
  });
});
