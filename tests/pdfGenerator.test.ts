import { describe, it, expect } from "vitest";
import type { Recipe } from "../src/domain/recipe/types";
import type { CookbookOptions } from "../src/domain/export/cookbookGenerator";
import { generateCookbookPdf, sanitizePdfText } from "../src/domain/export/pdfGenerator";
import { buildCookbookDocumentLayout, type PdfDrawText } from "../src/domain/export/pdfLayout";
import { SAMPLE_RECIPES } from "../src/data/sampleRecipes";

function sampleRecipe(id: string, title: string): Recipe {
  return {
    id,
    title,
    description: "Classic crusty loaf — 1/2 cup starter & 350°F bake.",
    servings: 6,
    prepMinutes: 15,
    cookMinutes: 35,
    ingredientGroups: [
      {
        heading: "Dough",
        items: [
          { id: "1", raw: "3 ½ cups bread flour", scalable: true },
          { id: "2", raw: "1 ¼ tsp kosher salt", scalable: true }
        ]
      }
    ],
    directionGroups: [
      {
        heading: "Method",
        steps: [
          { id: "s1", text: "Mix flour and water until shaggy.", note: "Rest 20 minutes" },
          { id: "s2", text: "Bake at 450°F in Dutch oven until deep golden." }
        ]
      }
    ],
    notes: "Cool 1 hour before slicing.",
    nutrition: { calories: "220 kcal", protein: "7g", carbs: "44g", fat: "1g" },
    cookLog: [],
    courses: ["Breads"],
    categories: ["Baking"],
    collectionIds: [],
    tags: [],
    rating: 5,
    favorite: false,
    photoIds: [],
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    schemaVersion: 1
  };
}

describe("Pure PDF Generator", (): void => {
  it("keeps printable fractions, accents, punctuation and temperatures", (): void => {
    const text = "Préchauffer à 450°F — add 3 ½ cups";
    expect(sanitizePdfText(text)).toBe(text);
  });

  it("generates valid PDF-1.4 bytes with xref and trailer for single recipe and multi-recipe cookbooks", (): void => {
    const options: CookbookOptions = {
      title: "Artisan Bakery",
      subtitle: "Weekend Loaves",
      author: "Home Baker",
      includeCover: true,
      includeToc: true,
      includeNotes: true,
      includeNutrition: true,
      nutritionPlacement: "appendix",
      includePhotos: false,
      twoColumnLayout: true,
      pageBreakAfterRecipe: true,
      fontSize: "standard"
    };

    const bytes = generateCookbookPdf(
      [sampleRecipe("r1", "Country Sourdough"), sampleRecipe("r2", "Garlic Focaccia")],
      options
    );
    const pdfText = new TextDecoder("latin1").decode(bytes);

    expect(pdfText.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfText).toContain("/Type /Catalog");
    expect(pdfText).toContain("(Contents) Tj");
    expect(pdfText).toContain("Country Sourdough");
    expect(pdfText).toContain("Garlic Focaccia");
    expect(pdfText).toContain("cups bread flour");
    expect(pdfText).toContain("(Nutrition appendix) Tj");
    expect(pdfText).toContain("/Subtype /Link");
    expect(pdfText).toContain("xref");
    expect(pdfText.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("respects 1-col vs 2-col coordinates, ratings, and embeds binary JPEG XObjects cleanly", (): void => {
    const r1 = sampleRecipe("r1", "Country Sourdough");
    r1.photoIds = ["https://example.com/loaf.jpg"];
    const baseOpts: CookbookOptions = {
      title: "Test PDF",
      subtitle: "",
      author: "",
      includeCover: false,
      includeToc: false,
      includeNotes: true,
      includeNutrition: true,
      includeRatings: true,
      includePhotos: true,
      twoColumnLayout: true,
      pageBreakAfterRecipe: false,
      fontSize: "standard"
    };

    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const twoColBytes = generateCookbookPdf([r1], baseOpts, [], {
      r1: { recipeId: "r1", jpegBytes: fakeJpeg, width: 640, height: 480 }
    });
    const oneColBytes = generateCookbookPdf([r1], { ...baseOpts, twoColumnLayout: false, includeRatings: false });

    const twoColText = new TextDecoder("latin1").decode(twoColBytes);
    const oneColText = new TextDecoder("latin1").decode(oneColBytes);

    const sectionTitles = (options: CookbookOptions): PdfDrawText[] =>
      buildCookbookDocumentLayout([r1], options).pages.flatMap(({ ops }): PdfDrawText[] =>
        ops.filter((op): op is PdfDrawText => op.kind === "text" && ["Ingredients", "Directions"].includes(op.text)));
    const [sideIngredients, sideDirections] = sectionTitles(baseOpts);
    const [stackIngredients, stackDirections] = sectionTitles({ ...baseOpts, twoColumnLayout: false });
    expect(sideDirections.x).toBeGreaterThan(sideIngredients.x);
    expect(sideDirections.y).toBe(sideIngredients.y);
    expect(stackDirections.x).toBe(stackIngredients.x);
    expect(stackDirections.y).toBeLessThan(stackIngredients.y);
    expect(twoColText).toContain("/Subtype /Image");
    expect(twoColText).toContain("/Filter /DCTDecode");
    expect(buildCookbookDocumentLayout([r1], baseOpts).pages.some(({ ops }): boolean => ops.some((op): boolean => op.kind === "stars"))).toBe(true);
    expect(oneColText).not.toContain("/Subtype /Image");
  });

  it("prints inline nutrition, uses section-specific point sizes, and omits disabled content", (): void => {
    const recipe = sampleRecipe("r1", "Country Sourdough");
    const options: CookbookOptions = {
      title: "Bakery", subtitle: "", author: "",
      includeCover: false, includeToc: false, includeNotes: true, includeNutrition: true, includePhotos: false,
      twoColumnLayout: false, pageBreakAfterRecipe: false, fontSize: "compact",
      sectionFontSizes: { title: 29, directions: 16, ingredients: 9, notes: 14, nutrition: 12 }
    };
    const layout = buildCookbookDocumentLayout([recipe], options);
    const text = layout.pages.flatMap(({ ops }): PdfDrawText[] => ops.filter((op): op is PdfDrawText => op.kind === "text"));
    expect(layout.appendixStartPage).toBeNull();
    expect(text.map((op): string => op.text)).toEqual(expect.arrayContaining(["6 servings", "Serving size", "1/6 of the recipe"]));
    expect(layout.pages.some(({ ops }): boolean => ops.some(({ kind }): boolean => kind === "stars"))).toBe(false);
    for (const [label, size] of [["Country Sourdough", 29], ["Directions", 16], ["Ingredients", 9], ["Cook's notes", 14], ["Calories", 12]] as const) {
      expect(text.find((op): boolean => op.text === label)?.size).toBe(size);
    }
    const bytes = generateCookbookPdf([recipe], { ...options, includeNutrition: false, includeNotes: false });
    const saved = new TextDecoder().decode(bytes);
    expect(saved).not.toContain("220 kcal");
    expect(saved).not.toContain("Cool 1 hour");
  });

  it("prints the source serving size for imported nutrition and the cooking portion in the recipe header", (): void => {
    const recipe = {
      ...sampleRecipe("r1", "Tenderloin"),
      servingSize: "One of six portions",
      nutrition: { servingSize: "1 slice (140 g)", calories: "525 kcal" }
    };
    const layout = buildCookbookDocumentLayout([recipe], {
      title: recipe.title, subtitle: "", author: "", includeCover: false, includeToc: false,
      includeNotes: false, includeNutrition: true, includePhotos: false, twoColumnLayout: true,
      pageBreakAfterRecipe: false, fontSize: "standard"
    });
    const text = layout.pages.flatMap(({ ops }): string[] => ops.flatMap((op): string[] => op.kind === "text" ? [op.text] : []));
    expect(text).toEqual(expect.arrayContaining(["One of six portions", "Serving size: 1 slice (140 g) / 6 servings", "525 kcal"]));
  });

  it("identifies the recipe on pages where the recipe continues", (): void => {
    const recipe = sampleRecipe("r1", "Country Sourdough");
    recipe.directionGroups[0].steps = Array.from({ length: 40 }, (_, index) => ({
      id: String(index),
      text: "Gently fold the starter into the flour and water until no dry flour remains."
    }));
    const layout = buildCookbookDocumentLayout([recipe], {
      title: "Bakery", subtitle: "", author: "", includeCover: false, includeToc: false,
      includeNotes: false, includeNutrition: true, includePhotos: false,
      twoColumnLayout: true, pageBreakAfterRecipe: true, fontSize: "standard"
    });
    expect(layout.pages.length).toBeGreaterThan(1);
    for (const page of layout.pages.slice(1)) {
      expect(page.ops.some((op): boolean => op.kind === "text" && op.text === "Country Sourdough (continued)")).toBe(true);
    }
  });

  it("keeps appendix recipe headings and their nutrition tables on the same page", (): void => {
    const recipes = [...SAMPLE_RECIPES].sort((left, right): number => left.title.localeCompare(right.title));
    const layout = buildCookbookDocumentLayout(recipes, {
      title: "Sample cookbook", subtitle: "", author: "", includeCover: true, includeToc: true,
      includeNotes: true, includeNutrition: true, includePhotos: false, twoColumnLayout: true,
      pageBreakAfterRecipe: true, fontSize: "standard", nutritionPlacement: "appendix"
    });
    expect(layout.appendixStartPage).not.toBeNull();
    for (const page of layout.pages.slice(layout.appendixStartPage! - 1)) {
      const facts = page.ops.filter((op): boolean => op.kind === "text" && op.text === "Calories");
      expect(facts.length).toBe(page.links.length);
    }
    expect(Object.keys(layout.nutritionAppendixPage)).toHaveLength(recipes.length);
  });
});
