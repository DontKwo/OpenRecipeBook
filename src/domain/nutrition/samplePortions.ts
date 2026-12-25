import type { Recipe } from "../recipe/types";

interface SamplePortion {
  servings: number;
  size: string;
  assumptions?: string;
  ingredients?: Record<string, { food: string; grams: number }>;
}

// Weights here apply to the quoted ingredient line in its original recipe only.
// They describe what's served after draining, frying, or removing aromatics.
const SAMPLE_PORTIONS: Record<string, SamplePortion> = {
  "recipe-starbucks-lemon-loaf": {
    servings: 8, size: "1 slice (1/8 loaf)",
    assumptions: "Uses sour cream and canola oil."
  },
  "recipe-avalanche-bars": {
    servings: 32, size: "1 bar, about 32 g (1/32 of the pan)",
    assumptions: "White chocolate is measured as chips before melting."
  },
  "recipe-lemon-bars": { servings: 24, size: "1 bar (1/24 of the pan)" },
  "recipe-chicken-tortilla-soup": {
    servings: 6, size: "About 1 3/4 cups with toppings",
    assumptions: "Includes the listed toppings and uses drained beans.",
    ingredients: {
      "15 oz can black beans, rinsed and drained": { food: "canned black beans", grams: 255 },
      "2 large boneless chicken breasts, halved, cooked and cut into bite-sized pieces": { food: "cooked chicken breast", grams: 340 }
    }
  },
  "recipe-mashed-baked-potatoes": {
    servings: 6, size: "1/6 of the casserole",
    assumptions: "Uses 1 tablespoon fajita seasoning and 1/2 teaspoon salt for the batch.",
    ingredients: {
      "Fajita Seasoning": { food: "fajita seasoning", grams: 8 },
      "Salt and pepper to taste": { food: "salt and pepper", grams: 3.5 }
    }
  },
  "recipe-lemon-chicken": {
    servings: 4, size: "About 4 oz cooked chicken with sauce",
    assumptions: "Uses 1/2 teaspoon salt for the batch. Optional lemon slices are garnish.",
    ingredients: {
      "salt and pepper to taste": { food: "salt and pepper", grams: 3.5 },
      "lemon slices for serving, optional": { food: "lemon", grams: 0 }
    }
  },
  "recipe-bbq-mac-n-cheese": {
    servings: 6, size: "1/6 of the casserole",
    assumptions: "Includes one small prepared box of cornbread and uses cheddar.",
    ingredients: {
      "16 oz cheese": { food: "cheddar cheese", grams: 454 },
      "Cornbread (to taste, make a box)": { food: "prepared cornbread", grams: 360 },
      "Salt and pepper to taste": { food: "salt and pepper", grams: 3.5 }
    }
  },
  "recipe-nashville-hot-chicken": {
    servings: 4, size: "1/4 of the fried chicken and sauce",
    assumptions: "Includes 1/2 cup oil in the sauce, about 2 tablespoons absorbed during frying, and half the dredge.",
    ingredients: {
      "Kosher salt": { food: "kosher salt", grams: 3 },
      "Freshly ground black pepper": { food: "black pepper", grams: 1 },
      "2 cups whole milk or buttermilk": { food: "whole milk", grams: 244 },
      "3 large eggs": { food: "egg", grams: 75 },
      "1 tbsp. hot sauce": { food: "hot sauce", grams: 7.1 },
      "2 c. all-purpose flour": { food: "all-purpose flour", grams: 125 },
      "2 tsp. paprika": { food: "paprika", grams: 2.3 },
      "1 tsp. cayenne pepper": { food: "cayenne pepper", grams: 0.9 },
      "4 cups vegetable oil, for frying": { food: "vegetable oil", grams: 136 }
    }
  },
  "recipe-chicken-white-queso": {
    servings: 8, size: "1/8 of the dip with 1 oz tortilla chips",
    assumptions: "Includes 1 oz chips per serving and assumes 2 teaspoons of chicken seasoning for the batch.",
    ingredients: {
      "Seasoning for chicken (onion powder, garlic powder, salt, pepper, cayenne pepper, chili powder, paprika) to taste": { food: "fajita seasoning", grams: 5 },
      "3/4 tsp cumin and garlic powder": { food: "cumin and garlic powder", grams: 3.9 },
      "Salt, pepper, and cayenne pepper to taste": { food: "salt and pepper", grams: 3.5 },
      "Plenty of tortilla chips": { food: "tortilla chips", grams: 227 }
    }
  },
  "recipe-lazy-spanish-rice": {
    servings: 4, size: "About 1 cup cooked rice",
    ingredients: { "11/2 cups uncooked rice": { food: "white rice", grams: 278 } }
  },
  "recipe-gordon-ramsay-potatoes": {
    servings: 6, size: "1/6 of the potatoes",
    ingredients: {
      "2 tbsp finely chopped woody herbs: rosemary, thyme, sage": { food: "woody herbs", grams: 4 },
      "2 tbsp finely chopped soft herbs: parsley, chives, dill": { food: "soft herbs", grams: 6 }
    }
  },
  "recipe-dinner-rolls": { servings: 24, size: "1 roll" },
  "recipe-slow-cooker-turkey-breast-with-aromatics": {
    servings: 8, size: "About 5 oz cooked turkey with skin",
    assumptions: "Uses a 5 lb unbrined bird and estimates 2 1/2 lb cooked edible turkey. Whole aromatics are removed.",
    ingredients: {
      "Whole turkey": { food: "cooked turkey", grams: 1134 },
      "Juice of 1 lemon": { food: "lemon juice", grams: 48 },
      "1 head of garlic, cut in half horizontally": { food: "garlic", grams: 0 },
      "1 onion (brown, yellow or white), unpeeled, cut in half": { food: "onion", grams: 0 },
      "1/2 yellow onion, peeled and quartered": { food: "onion", grams: 0 },
      "Tops and bottoms of a bunch of celery": { food: "celery", grams: 0 },
      "1 to 2 carrots": { food: "carrot", grams: 0 },
      "1 bunch of parsley": { food: "parsley", grams: 0 },
      "5 sprigs of thyme (or 2 tsp dried thyme leaves)": { food: "thyme", grams: 0 },
      "Several sprigs of fresh rosemary": { food: "rosemary", grams: 0 },
      "5 grinds of black pepper": { food: "black pepper", grams: 0.5 }
    }
  },
  "recipe-turkey-gravy": {
    servings: 8, size: "About 1/2 cup gravy",
    assumptions: "Uses skimmed pan drippings estimated from unsalted homemade-style stock.",
    ingredients: { "4 cups pan drippings (or see options below the recipe)": { food: "chicken stock", grams: 960 } }
  },
  "recipe-broccoli-with-garlic-butter-cashews": { servings: 4, size: "1/4 of the broccoli and sauce" },
  "recipe-bisquick-sausage-balls": { servings: 24, size: "1 sausage ball" },
  "recipe-cheesecake-factory-brown-bread": {
    servings: 18, size: "1 slice (1/18 of the batch)",
    ingredients: { "1/4 cup-ish rolled oats for the top": { food: "rolled oats", grams: 20.25 } }
  },
  "recipe-cold-brew-thai-tea": {
    servings: 12, size: "About 1 1/2 cups, before ice",
    assumptions: "Uses unsweetened Thai tea leaves. Counts the strained tea, added sugar, and cream.",
    ingredients: {
      "14.5 cups cold water": { food: "brewed black tea", grams: 3437 },
      "1/4 cup + 1 tbsp Thai tea mix": { food: "brewed black tea", grams: 0 }
    }
  },
  "recipe-texas-roadhouse-butter": { servings: 8, size: "About 1 1/2 tablespoons" },
  "recipe-texas-roadhouse-rolls": { servings: 24, size: "1 roll" }
};

export function getSamplePortion(recipe: Recipe): SamplePortion | undefined {
  return Object.hasOwn(SAMPLE_PORTIONS, recipe.id) ? SAMPLE_PORTIONS[recipe.id] : undefined;
}
