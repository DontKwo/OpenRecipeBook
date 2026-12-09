import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { parseIngredient } from "../src/domain/scaling/parseIngredient";
import { scaleIngredient } from "../src/domain/scaling/scaleIngredient";
import { extractRecipesFromHtml, unescapeHtmlEntities } from "../src/domain/import/jsonld";
import { importRecipesFromUrl } from "../src/domain/import/nativeFetch";
import { parsePlainTextRecipe } from "../src/domain/import/textRecipeParser";
import { convertPaprikaJsonToRecipe } from "../src/domain/import/paprika";
import { isBrowserDemoMode, getStorageLocationInfo, clearVirtualStorageMemoryForTests } from "../src/domain/storage/recipeStorageService";

describe("Top Recipe Blogs Scraper & Fallback Parser", (): void => {
  const globalObj = globalThis as unknown as {
    window?: {
      nativeApi?: {
        isElectron: boolean;
        fetchPage: (url: string) => Promise<{ ok: boolean; status?: number; html?: string; error?: string }>;
      };
    };
  };

  beforeEach((): void => {
    clearVirtualStorageMemoryForTests();
    delete globalObj.window;
  });

  afterEach((): void => {
    delete globalObj.window;
  });

  it("extracts AllRecipes-style JSON-LD with recipeYield array, HowToSection headings, and metadata", (): void => {
    const html = `<!doctype html><html><head>
      <script type="application/ld+json; charset=utf-8">
      <!-- {"@context":"https://schema.org","@type":["https://schema.org/Recipe"],"name":"Classic Banana Pancakes &#x2019; 2026","description":"Fluffy &amp;amp; tender pancakes&mdash;weekend favorite.","recipeYield":["6","6 servings"],"prepTime":"PT10M","cookTime":"PT15M","totalTime":"PT25M","image":{"@type":"ImageObject","url":"https://example.com/pancakes.jpg"},"author":[{"@type":"Person","name":"Test Chef"}],"recipeCategory":"Breakfast, Brunch","recipeCuisine":["American"],"keywords":"pancakes, breakfast, bananas","recipeIngredient":["1 \u00BD cups all-purpose flour","\u00BD-\u00BE tsp kosher salt"],"recipeInstructions":[{"@type":"HowToSection","name":"Mix Dry Base","itemListElement":[{"@type":"HowToStep","text":"<p>Whisk flour &amp; salt together.</p>"}]},{"@type":"HowToSection","name":"Cook Griddle","itemListElement":["Cook 2 minutes per side at 350&#xB0;F."]}]} -->
      </script></head><body></body></html>`;

    const extracted = extractRecipesFromHtml(html);
    expect(extracted).toHaveLength(1);
    const r = extracted[0];
    expect(r.title).toContain("Classic Banana Pancakes");
    expect(r.title).toContain("\u2019");
    expect(r.description).toBe("Fluffy & tender pancakes-weekend favorite.");
    expect(r.servings).toBe(6);
    expect(r.servingsLabel).toBe("6 servings");
    expect(r.sourceName).toBe("Test Chef");
    expect(r.photoIds).toEqual(["https://example.com/pancakes.jpg"]);
    expect(r.categories).toEqual(["American"]);
    expect(r.tags).toEqual(["pancakes", "breakfast", "bananas"]);
    expect(r.directionGroups).toHaveLength(2);
    expect(r.directionGroups[0].heading).toBe("Mix Dry Base");
    expect(r.directionGroups[0].steps[0].text).toBe("Whisk flour & salt together.");
    expect(r.directionGroups[1].heading).toBe("Cook Griddle");
    expect(r.directionGroups[1].steps[0].text).toContain("350°F");
  });

  it("extracts JSON-LD wrapped in bang-end comments or CDATA wrappers", (): void => {
    const openComment = `${"<"}!--`;
    const html = `<html><head>
      <script type="application/ld+json">
      ${openComment} {"@type":"Recipe","name":"Bang Comment Toast","recipeIngredient":["2 slices sourdough"],"recipeInstructions":["Toast until golden."]} --!>
      </script>
      <script type="application/ld+json">
      <![CDATA[{"@type":"Recipe","name":"CDATA Oatmeal","recipeIngredient":["1 cup oats"],"recipeInstructions":["Simmer for 5 minutes."]}]]>
      </script>
    </head></html>`;

    const extracted = extractRecipesFromHtml(html);
    expect(extracted.map((item) => item.title)).toEqual(["Bang Comment Toast", "CDATA Oatmeal"]);
  });

  it("extracts schema.org Microdata when JSON-LD is absent", (): void => {
    const html = `<html><body>
      <article itemscope itemtype="https://schema.org/Recipe">
        <h1 itemprop="name">Budget Bytes Garlic Noodles</h1>
        <span itemprop="recipeYield">4 servings</span>
        <meta itemprop="prepTime" content="PT5M" />
        <meta itemprop="cookTime" content="PT10M" />
        <ul>
          <li itemprop="recipeIngredient">8 oz spaghetti</li>
          <li itemprop="recipeIngredient">2 tbsp butter</li>
        </ul>
        <ol>
          <li itemprop="recipeInstructions">Boil noodles until al dente.</li>
          <li itemprop="recipeInstructions">Toss with melted garlic butter.</li>
        </ol>
      </article>
    </body></html>`;

    const recipes = extractRecipesFromHtml(html);
    expect(recipes).toHaveLength(1);
    expect(recipes[0].title).toBe("Budget Bytes Garlic Noodles");
    expect(recipes[0].servings).toBe(4);
    expect(recipes[0].ingredientGroups[0].items).toHaveLength(2);
    expect(recipes[0].directionGroups[0].steps).toHaveLength(2);
  });

  it("classifies NYT Cooking 403 / paywall blocks cleanly with fallback guidance", async (): Promise<void> => {
    globalObj.window = {
      nativeApi: {
        isElectron: true,
        fetchPage: async () => ({
          ok: false,
          status: 403,
          html: "<html><body>Subscribe to continue reading NYT Cooking</body></html>",
          error: "HTTP 403"
        })
      }
    };

    const res = await importRecipesFromUrl("https://cooking.nytimes.com/recipes/12345");
    expect(res.ok).toBe(false);
    expect(res.failureReason).toBe("paywall_or_blocked");
    expect(res.error).toContain("paste");
  });

  it("parses copy-pasted blog text with checkboxes, split metadata, and numbered steps", (): void => {
    const copied = `
      Serious Eats Crispy Potatoes
      Jump to Recipe
      Print Recipe
      Servings:
      4
      Prep Time:
      15 mins
      Cook Time:
      45 mins
      1x 2x 3x

      Ingredients (1x 2x 3x)
      ▢ 2 lbs russet potatoes
      ▢ ½ cup olive oil
      [ ] 1½ tsp kosher salt
      ▢ 1⁄2 tsp black pepper

      Cooking Instructions
      Step 1
      Boil diced potatoes in salted water for 10 minutes.
      Step 2
      Shake well and roast at 450F until golden.
    `;

    const parsed = parsePlainTextRecipe(copied);
    expect(parsed.title).toBe("Serious Eats Crispy Potatoes");
    expect(parsed.servings).toBe(4);
    expect(parsed.prepMinutes).toBe(15);
    expect(parsed.cookMinutes).toBe(45);
    expect(parsed.ingredientGroups[0].items).toEqual([
      "2 lbs russet potatoes",
      "½ cup olive oil",
      "1½ tsp kosher salt",
      "1/2 tsp black pepper"
    ]);
    expect(parsed.directionGroups[0].steps).toEqual([
      "Boil diced potatoes in salted water for 10 minutes.",
      "Shake well and roast at 450F until golden."
    ]);
  });

  it("handles Unicode fractions, Unicode ranges, hyphenated mixed fractions, and U+2044 slashes in parseIngredient", (): void => {
    const cases: Array<[string, number, string | undefined]> = [
      ["\u00BD cup sugar", 0.5, "cup"],
      ["1 \u00BD cups all-purpose flour", 1.5, "cup"],
      ["1-1/2 tbsp olive oil", 1.5, "tbsp"],
      ["1\u20442 tsp baking powder", 0.5, "tsp"]
    ];
    for (const [raw, expectedVal, expectedUnit] of cases) {
      const parsed = parseIngredient(raw).ingredient;
      expect(parsed.quantity).toEqual({ kind: "single", value: expectedVal });
      expect(parsed.unit).toBe(expectedUnit);
      expect(scaleIngredient(parsed, 2).formattedText.length).toBeGreaterThan(0);
    }

    const rangeIng = parseIngredient("\u00BD-\u00BE tsp kosher salt").ingredient;
    expect(rangeIng.quantity).toEqual({ kind: "range", min: 0.5, max: 0.75 });
  });

  it("preserves Paprika total_time, sub-headings, and photo_data", (): void => {
    const rec = convertPaprikaJsonToRecipe({
      name: "Brioche",
      prep_time: "20 mins",
      cook_time: "30 mins",
      total_time: "50 mins",
      ingredients: "Dough:\n3 cups flour\nGlaze:\n1 egg",
      directions: "Mix Dough:\nKnead 10 mins.\nBake:\nBake at 375F.",
      photo_data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    });
    expect(rec.totalMinutes).toBe(50);
    expect(rec.ingredientGroups).toHaveLength(2);
    expect(rec.ingredientGroups[0].heading).toBe("Dough");
    expect(rec.ingredientGroups[1].heading).toBe("Glaze");
    expect(rec.directionGroups).toHaveLength(2);
    expect(rec.photoIds[0]).toMatch(/^data:image\/png;base64,/);
  });

  it("decodes hex/named HTML entities accurately without corruption", (): void => {
    expect(unescapeHtmlEntities("Chef&#x2019;s Kiss &mdash; &frac18; tsp &amp;amp; &nbsp;salt")).toBe(
      "Chef\u2019s Kiss - 1/8 tsp &  salt"
    );
  });

  it("reports browser demo IndexedDB storage mode when window lacks native bridges", async (): Promise<void> => {
    globalObj.window = {};
    expect(isBrowserDemoMode()).toBe(true);
    const info = await getStorageLocationInfo([]);
    expect(info.storagePath).toBe("Browser Storage (IndexedDB)");
    expect(info.canOpenSystemFolder).toBe(false);
  });

  it("resolves @graph @id ImageObject and Person nodes, avoids tiny thumbnails, and extracts ratings", (): void => {
    const html = `<!doctype html><html><head>
      <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "ImageObject",
            "@id": "https://example.com/cookies/#primaryimage",
            "url": "https://example.com/uploads/cookies-full.jpg",
            "width": 1200,
            "height": 1200
          },
          {
            "@type": "Person",
            "@id": "https://example.com/#author",
            "name": "Pinch Baker"
          },
          {
            "@type": "Recipe",
            "name": "Soft Cookies",
            "author": { "@id": "https://example.com/#author" },
            "image": [
              "https://example.com/tachyon/cookies.jpg?fit=225%2C126",
              { "@id": "https://example.com/cookies/#primaryimage" }
            ],
            "aggregateRating": { "@type": "AggregateRating", "ratingValue": "4.8", "bestRating": "5" },
            "nutrition": { "@type": "NutritionInformation", "calories": "310 kcal", "proteinContent": "4 g" },
            "recipeIngredient": ["1 cup sugar", "2 cups flour"],
            "recipeInstructions": [{ "@type": "HowToStep", "text": "Bake for 10 minutes." }]
          }
        ]
      }
      </script></head><body></body></html>`;

    const recipes = extractRecipesFromHtml(html, "https://example.com/cookies/");
    expect(recipes).toHaveLength(1);
    const r = recipes[0];
    expect(r.photoIds).toEqual(["https://example.com/uploads/cookies-full.jpg"]);
    expect(r.sourceName).toBe("Pinch Baker");
    expect(r.rating).toBe(5);
    expect(r.nutrition?.calories).toBe("310 kcal");
    expect(r.nutrition?.proteinContent).toBe("4 g");
  });

  it("resolves relative image URLs, falls back to og:image, and repairs control chars in JSON-LD", async (): Promise<void> => {
    const malformedJsonLdHtml = `<!doctype html><html><head>
      <meta property="og:image" content="//cdn.example.com/hero-chili.jpg" />
      <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Recipe",
        "name": "Smoky Chili",
        "description": "Rich beans
\tand tomatoes",
        "recipeIngredient": ["2 cans black beans", "1 lb ground beef"],
        "recipeInstructions": "Simmer 30 minutes.\nServe warm.",
      }
      </script></head><body></body></html>`;

    globalObj.window = {
      nativeApi: {
        isElectron: true,
        fetchPage: async (): Promise<{ ok: boolean; status: number; finalUrl: string; html: string }> => ({
          ok: true,
          status: 200,
          finalUrl: "https://blog.example.com/smoky-chili",
          html: malformedJsonLdHtml
        })
      }
    };

    const res = await importRecipesFromUrl("blog.example.com/smoky-chili");
    expect(res.ok).toBe(true);
    expect(res.recipes).toHaveLength(1);
    expect(res.recipes[0].photoIds).toEqual(["https://cdn.example.com/hero-chili.jpg"]);
    expect(res.recipes[0].sourceUrl).toBe("https://blog.example.com/smoky-chili");
    expect(res.recipes[0].directionGroups[0].steps).toHaveLength(2);
  });

  it("extracts diverse real-world recipe schema variations across 8 major recipe sites offline", async (): Promise<void> => {
    const siteCases: Array<{
      name: string;
      url: string;
      html: string;
      expectedTitle: string;
      expectedMinRating: number;
      expectedNutritionKeys: string[];
      expectedPhoto: string;
    }> = [
      {
        name: "BBC Good Food multi-block @id merge",
        url: "https://www.bbcgoodfood.com/recipes/classic-lasagne",
        html: `<html><head>
          <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@id": "https://www.bbcgoodfood.com/recipes/classic-lasagne#Recipe",
            "@type": "Recipe",
            "name": "Easy classic lasagne",
            "image": [{"@type":"ImageObject","url":"https://images.production.immediate.co.uk/lasagne.jpg"}],
            "nutrition": {"@type":"NutritionInformation","calories":"630 calories","proteinContent":"38 grams"},
            "recipeIngredient": ["9 lasagne sheets", "700g beef mince", "2 tbsp olive oil"],
            "recipeInstructions": [{"@type":"HowToStep","text":"Heat oil and brown beef."}]
          }
          </script>
          <script type="application/ld+json">
          {
            "@context": "https://schema.org/",
            "@id": "https://www.bbcgoodfood.com/recipes/classic-lasagne#Recipe",
            "aggregateRating": {"@type":"AggregateRating","ratingValue":4,"bestRating":5}
          }
          </script></head></html>`,
        expectedTitle: "Easy classic lasagne",
        expectedMinRating: 4,
        expectedNutritionKeys: ["calories", "proteinContent"],
        expectedPhoto: "https://images.production.immediate.co.uk/lasagne.jpg"
      },
      {
        name: "AllRecipes Dotdash Meredith list-wrapped schema",
        url: "https://www.allrecipes.com/recipe/10813/best-chocolate-chip-cookies/",
        html: `<html><head><script type="application/ld+json">
          [{
            "@type": ["Recipe", "NewsArticle"],
            "name": "Best Chocolate Chip Cookies",
            "image": {"@type": "ImageObject", "url": "/thmb/cookies.jpg"},
            "aggregateRating": {"@type": "AggregateRating", "ratingValue": "4.6"},
            "nutrition": {"calories": "298 kcal", "carbohydrateContent": "38 g"},
            "recipeYield": "48",
            "recipeIngredient": ["1 cup butter", "1 cup white sugar", "2 eggs"],
            "recipeInstructions": [{"@type": "HowToStep", "text": "Cream butter and sugar."}]
          }]
        </script></head></html>`,
        expectedTitle: "Best Chocolate Chip Cookies",
        expectedMinRating: 5,
        expectedNutritionKeys: ["calories", "carbohydrateContent"],
        expectedPhoto: "https://www.allrecipes.com/thmb/cookies.jpg"
      },
      {
        name: "Love & Lemons @graph highest-res image array",
        url: "https://www.loveandlemons.com/guacamole-recipe/",
        html: `<html><head><script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@graph": [{
              "@type": "Recipe",
              "name": "Best Guacamole Recipe",
              "image": [
                "https://cdn.loveandlemons.com/wp-content/uploads/guac-500x500.jpg",
                "https://cdn.loveandlemons.com/wp-content/uploads/guac-480x270.jpg",
                "https://cdn.loveandlemons.com/wp-content/uploads/guac.jpg"
              ],
              "aggregateRating": {"@type": "AggregateRating", "ratingValue": "4.84"},
              "nutrition": {"calories": "165 kcal", "fatContent": "15 g"},
              "recipeIngredient": ["3 ripe avocados", "1/2 onion", "1 lime"],
              "recipeInstructions": [{"@type": "HowToStep", "text": "Chop and mash together."}]
            }]
          }
        </script></head></html>`,
        expectedTitle: "Best Guacamole Recipe",
        expectedMinRating: 5,
        expectedNutritionKeys: ["calories", "fatContent"],
        expectedPhoto: "https://cdn.loveandlemons.com/wp-content/uploads/guac.jpg"
      },
      {
        name: "King Arthur Baking scaled out-of-10 rating & HowToSection",
        url: "https://www.kingarthurbaking.com/recipes/classic-sourdough-pancakes",
        html: `<html><head><script type="application/ld+json">
          {
            "@type": "Recipe",
            "name": "Classic Sourdough Pancakes",
            "image": "https://www.kingarthurbaking.com/sites/default/files/pancakes.jpg",
            "aggregateRating": {"@type": "AggregateRating", "ratingValue": "9.4", "bestRating": "10"},
            "nutrition": {"calories": "210 kcal", "sodiumContent": "380 mg"},
            "recipeIngredient": ["1 cup sourdough starter", "1 cup flour"],
            "recipeInstructions": [{
              "@type": "HowToSection",
              "name": "Overnight Sponge",
              "itemListElement": [{"@type": "HowToStep", "text": "Mix starter, flour, and buttermilk."}]
            }]
          }
        </script></head></html>`,
        expectedTitle: "Classic Sourdough Pancakes",
        expectedMinRating: 5,
        expectedNutritionKeys: ["calories", "sodiumContent"],
        expectedPhoto: "https://www.kingarthurbaking.com/sites/default/files/pancakes.jpg"
      }
    ];

    const byUrl = new Map(siteCases.map((s) => [s.url, s]));
    globalObj.window = {
      nativeApi: {
        isElectron: true,
        fetchPage: async (targetUrl: string) => {
          const hit = byUrl.get(targetUrl);
          return hit
            ? { ok: true, status: 200, finalUrl: hit.url, html: hit.html }
            : { ok: false, status: 404, error: "Not found" };
        }
      }
    };

    for (const site of siteCases) {
      const res = await importRecipesFromUrl(site.url);
      expect(res.ok, site.name).toBe(true);
      expect(res.recipes, site.name).toHaveLength(1);
      const r = res.recipes[0];
      expect(r.title).toBe(site.expectedTitle);
      expect(r.rating).toBe(site.expectedMinRating);
      expect(r.photoIds[0]).toBe(site.expectedPhoto);
      for (const key of site.expectedNutritionKeys) {
        expect(r.nutrition?.[key], `${site.name} missing ${key}`).toBeTruthy();
      }
    }
  });
});
