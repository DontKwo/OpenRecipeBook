import { describe, it, expect } from "vitest";
import type { Recipe } from "../src/domain/recipe/types";
import type { CookbookOptions } from "../src/domain/export/cookbookGenerator";
import { generateCookbookPdf, sanitizePdfText } from "../src/domain/export/pdfGenerator";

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
  it("sanitizes Unicode fractions and temperature glyphs to ASCII", (): void => {
    const clean = sanitizePdfText("Add 3 ½ cups at 450°F — “warm”");
    expect(clean).toContain("3 1/2 cups");
    expect(clean).toContain("450 deg F");
    expect(clean).toContain('"warm"');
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
    expect(pdfText).toContain("Table of Contents");
    expect(pdfText).toContain("Country Sourdough");
    expect(pdfText).toContain("Garlic Focaccia");
    expect(pdfText).toContain("3 1/2 cups bread flour");
    expect(pdfText).toContain("APPENDIX A: NUTRITION FACTS");
    expect(pdfText).toContain("See Appendix A \\(p.");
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

    // 2-col places Directions header at right column (~x=262) instead of left margin (x=48)
    expect(twoColText).toContain("262.00");
    expect(oneColText).not.toContain("262.00");
    expect(twoColText).toContain("/Subtype /Image");
    expect(twoColText).toContain("/Filter /DCTDecode");
    expect(twoColText).toContain("Rating: 5/5");
    expect(oneColText).not.toContain("Rating: 5/5");
  });
});
