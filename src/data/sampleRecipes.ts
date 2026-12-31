import type { Recipe, Collection } from "../domain/recipe/types";

export const DEFAULT_COLLECTIONS: Collection[] = [
  {
    id: "col-thanksgiving",
    name: "Thanksgiving",
    description: "Traditional holiday feast essentials and family favorites",
    createdAt: "2026-11-13T12:00:00Z"
  },
  {
    id: "col-mains",
    name: "Mains",
    description: "Hearty centerpieces, weeknight dinners, and comfort classics",
    createdAt: "2026-11-13T12:00:00Z"
  },
  {
    id: "col-sides",
    name: "Sides",
    description: "Vegetables, potatoes, grains, and flavorful accompaniments",
    createdAt: "2026-11-13T12:00:00Z"
  },
  {
    id: "col-desserts",
    name: "Desserts",
    description: "Cakes, bars, sweet treats, and bakery delights",
    createdAt: "2026-11-13T12:00:00Z"
  },
  {
    id: "col-appetizers",
    name: "Appetizers",
    description: "Crowd-pleasing starters, dips, and party bites",
    createdAt: "2026-11-13T12:00:00Z"
  },
  {
    id: "col-breads",
    name: "Breads",
    description: "Rolls, artisan loaves, and warm skillet favorites",
    createdAt: "2026-11-13T12:00:00Z"
  },
  {
    id: "col-drinks",
    name: "Drinks",
    description: "Cold brews, teas, and refreshing beverages",
    createdAt: "2026-11-13T12:00:00Z"
  }
];

export const SAMPLE_RECIPES: Recipe[] = [
  {
    "id": "recipe-starbucks-lemon-loaf",
    "title": "Glazed Lemon Loaf",
    "description": "Bright, moist lemon loaf cake drizzled with a sweet, zesty lemon glaze.",
    "servings": 8,
    "servingsLabel": "servings",
    "prepMinutes": 15,
    "cookMinutes": 52,
    "totalMinutes": 67,
    "ingredientGroups": [
      {
        "heading": "Loaf",
        "items": [
          {
            "id": "recipe-starbucks-lemon-loaf-ing-1",
            "raw": "3 large eggs",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-2",
            "raw": "1 cup granulated sugar",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-3",
            "raw": "1 cup (8 ounces) sour cream or Greek yogurt",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-4",
            "raw": "1/2 cup canola or vegetable oil",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-5",
            "raw": "2 tablespoons lemon zest",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-6",
            "raw": "1 to 2 tablespoons lemon extract, to taste (not teaspoons)",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-7",
            "raw": "1 1/2 cups all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-8",
            "raw": "2 teaspoons baking powder",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-9",
            "raw": "1/2 teaspoon salt, or to taste",
            "scalable": true
          }
        ]
      },
      {
        "heading": "Lemon Glaze",
        "items": [
          {
            "id": "recipe-starbucks-lemon-loaf-ing-10",
            "raw": "1 cup confectioners' sugar",
            "scalable": true
          },
          {
            "id": "recipe-starbucks-lemon-loaf-ing-11",
            "raw": "3 tablespoons lemon juice, or as necessary for consistency",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-starbucks-lemon-loaf-step-1",
            "text": "Preheat oven to 350°F. Spray a 9x5-inch loaf pan with floured cooking spray, or grease and flour the pan; set aside."
          }
        ]
      },
      {
        "heading": "Make the loaf",
        "steps": [
          {
            "id": "recipe-starbucks-lemon-loaf-step-2",
            "text": "To a large bowl, add the eggs, sugar, and sour cream, and whisk vigorously until smooth and combined. Drizzle in the oil while whisking to combine."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-3",
            "text": "Add the lemon zest and lemon extract, and whisk to combine."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-4",
            "text": "Add 2 tablespoons of lemon extract for full-bodied lemon flavor, adjusting to taste."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-5",
            "text": "Add the flour, baking powder, and salt, and stir until just combined; don't overmix. Some lumps will be present and that's okay, don't try to stir them smooth."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-6",
            "text": "Turn the batter out into the prepared pan, smoothing the top lightly with a spatula."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-7",
            "text": "Bake for about 50 to 52 minutes, or until top is domed, set, and toothpick inserted in the center crack comes out clean or with a few moist crumbs but no batter. In the last 10 minutes of baking, tent pan with foil (loosely drape a sheet of foil over pan) to prevent excessive browning on the top and sides of bread before center cooks through."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-8",
            "text": "Allow loaf to cool in pan on top of a wire rack for at least 30 minutes (I cooled 4 hours) before turning out onto rack to cool completely before glazing."
          }
        ]
      },
      {
        "heading": "Make the lemon glaze",
        "steps": [
          {
            "id": "recipe-starbucks-lemon-loaf-step-9",
            "text": "To a small bowl, add the confectioner's sugar and slowly drizzle in the lemon juice while whisking until smooth and combined. You may need to play with the sugar and lemon juice amounts a bit as necessary for desired consistency and flavor."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-10",
            "text": "Evenly drizzle glaze over bread before slicing and serving."
          },
          {
            "id": "recipe-starbucks-lemon-loaf-step-11",
            "text": "Extra glaze can be spread on the cut surface of the bread like you'd spread butter on toast and it soaks right in, making the bread even moister and more lemony. Or you can halve the glaze recipe if you're not a glaze person."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Dessert",
      "Breakfast",
      "Snack"
    ],
    "categories": [
      "Baking",
      "Cakes"
    ],
    "collectionIds": ["col-desserts"],
    "tags": [
      "lemon",
      "cake",
      "starbucks",
      "baking"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-starbucks-lemon-loaf.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-avalanche-bars",
    "title": "Avalanche Bars",
    "description": "Crispy, chewy white chocolate peanut butter treats studded with mini marshmallows and chocolate chips.",
    "servings": 32,
    "servingsLabel": "bars",
    "prepMinutes": 15,
    "cookMinutes": 0,
    "totalMinutes": 15,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-avalanche-bars-ing-1",
            "raw": "4 cups melted white chocolate",
            "scalable": true
          },
          {
            "id": "recipe-avalanche-bars-ing-2",
            "raw": "1/2 cup peanut butter",
            "scalable": true
          },
          {
            "id": "recipe-avalanche-bars-ing-3",
            "raw": "3 cups rice krispies cereal",
            "scalable": true
          },
          {
            "id": "recipe-avalanche-bars-ing-4",
            "raw": "3 cups mini marshmallows (to taste)",
            "scalable": true
          },
          {
            "id": "recipe-avalanche-bars-ing-5",
            "raw": "1/2 cup mini chocolate chips",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-avalanche-bars-step-1",
            "text": "Melt 4 cups of white chocolate by microwaving for 30 seconds at a time, then stirring, to prevent burning."
          },
          {
            "id": "recipe-avalanche-bars-step-2",
            "text": "Mix with peanut butter in medium bowl, then use the mixture to completely coat rice krispies in another large bowl (when mixing be careful not to crush all the cereal). Let sit for a few minutes, then stir in the chocolate chips and mini marshmallows."
          },
          {
            "id": "recipe-avalanche-bars-step-3",
            "text": "Spray a 9x13 or similar size pan and put everything in, spreading it to fit the size of the pan and flatten the top."
          },
          {
            "id": "recipe-avalanche-bars-step-4",
            "text": "Stick in the fridge for 15 minutes or until hardened, then cut into 32 pieces or desired size (I find a metal spatula is easiest)."
          }
        ]
      }
    ],
    "notes": "- 1 batch costs about $14.10 to make or 44 cents per bar",
    "cookLog": [],
    "courses": [
      "Dessert",
      "Snack"
    ],
    "categories": [
      "No-Bake",
      "Bars"
    ],
    "collectionIds": ["col-desserts"],
    "tags": [
      "no-bake",
      "peanut-butter",
      "chocolate",
      "bars"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-avalanche-bars.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-lemon-bars",
    "title": "Lemon Bars",
    "description": "Classic sweet and tangy lemon curd bars on a golden buttery shortbread crust.",
    "servings": 24,
    "servingsLabel": "bars",
    "prepMinutes": 15,
    "cookMinutes": 40,
    "totalMinutes": 55,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-lemon-bars-ing-1",
            "raw": "1 cup butter, softened",
            "scalable": true
          },
          {
            "id": "recipe-lemon-bars-ing-2",
            "raw": "1/2 cup white sugar",
            "scalable": true
          },
          {
            "id": "recipe-lemon-bars-ing-3",
            "raw": "2 cups all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-lemon-bars-ing-4",
            "raw": "4 large eggs",
            "scalable": true
          },
          {
            "id": "recipe-lemon-bars-ing-5",
            "raw": "1 1/2 cups white sugar",
            "scalable": true
          },
          {
            "id": "recipe-lemon-bars-ing-6",
            "raw": "1/4 cup all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-lemon-bars-ing-7",
            "raw": "2 fruit, without seeds lemons, juiced (about 3 ounces)",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-lemon-bars-step-1",
            "text": "Preheat oven to 350°F (175°C)."
          },
          {
            "id": "recipe-lemon-bars-step-2",
            "text": "In a medium bowl, blend together softened butter, 2 cups flour and 1/2 cup sugar. Press into the bottom of an ungreased 9x13 inch pan."
          },
          {
            "id": "recipe-lemon-bars-step-3",
            "text": "Bake for 15 to 20 minutes in the preheated oven, or until firm and golden. In another bowl, whisk together the remaining 1 1/2 cups sugar and 1/4 cup flour. Whisk in the eggs and lemon juice. Pour over the baked crust."
          },
          {
            "id": "recipe-lemon-bars-step-4",
            "text": "Bake for an additional 20 minutes in the preheated oven. The bars will firm up as they cool. For a festive tray, make another pan using limes instead of lemons and adding a drop of green food coloring to give a very pale green. After both pans have cooled, cut into uniform 2 inch squares and arrange in a checker board fashion."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Dessert",
      "Snack"
    ],
    "categories": [
      "Baking",
      "Bars"
    ],
    "collectionIds": ["col-desserts"],
    "tags": [
      "lemon",
      "citrus",
      "dessert",
      "baking"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-lemon-bars.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-chicken-tortilla-soup",
    "title": "Chicken Tortilla Soup",
    "description": "Hearty Mexican chicken tortilla soup simmered with black beans, corn, tomatoes, and chiles.",
    "servings": 6,
    "servingsLabel": "servings",
    "prepMinutes": 15,
    "cookMinutes": 25,
    "totalMinutes": 40,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-chicken-tortilla-soup-ing-1",
            "raw": "1 tbsp olive oil",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-2",
            "raw": "1 medium onion, chopped",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-3",
            "raw": "3 cloves garlic, minced",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-4",
            "raw": "28 oz can crushed tomatoes",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-5",
            "raw": "10.5 oz can condensed chicken broth",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-6",
            "raw": "2 cups water",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-7",
            "raw": "2 tsp chili powder",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-8",
            "raw": "1 tsp dried oregano",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-9",
            "raw": "15 oz can black beans, rinsed and drained",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-10",
            "raw": "2 large boneless chicken breasts, halved, cooked and cut into bite-sized pieces",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-11",
            "raw": "1 cup whole corn kernels, cooked",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-12",
            "raw": "1 cup white hominy",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-13",
            "raw": "1 (4 ounce) can chopped green chile peppers",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-14",
            "raw": "1/4 cup chopped fresh cilantro",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-15",
            "raw": "1/2 cup crushed tortilla chips, or to taste",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-16",
            "raw": "2 medium avocados, sliced, or to taste",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-17",
            "raw": "1/2 cup shredded Monterey Jack cheese, or to taste",
            "scalable": true
          },
          {
            "id": "recipe-chicken-tortilla-soup-ing-18",
            "raw": "2 tablespoons chopped green onions, or to taste",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-chicken-tortilla-soup-step-1",
            "text": "Heat oil in a stockpot over medium heat. Add onion and garlic; saute until soft, about 5 minutes. Stir in chili powder and oregano."
          },
          {
            "id": "recipe-chicken-tortilla-soup-step-2",
            "text": "Stir in crushed tomatoes, condensed broth, and water; bring to a boil. Reduce heat and simmer for 5 to 10 minutes."
          },
          {
            "id": "recipe-chicken-tortilla-soup-step-3",
            "text": "Stir in black beans, cooked chicken, corn, hominy, chile peppers, and cilantro. Simmer for 10 minutes."
          },
          {
            "id": "recipe-chicken-tortilla-soup-step-4",
            "text": "Ladle soup into individual serving bowls, and top with crushed tortilla chips, avocado slices, Monterey Jack cheese, and green onions."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Dinner",
      "Lunch"
    ],
    "categories": [
      "Soups & Stews"
    ],
    "collectionIds": ["col-mains"],
    "tags": [
      "soup",
      "chicken",
      "mexican",
      "comfort-food"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-chicken-tortilla-soup.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-mashed-baked-potatoes",
    "title": "Mashed Baked Potatoes",
    "description": "Loaded mashed potatoes packed with seasoned chicken, crispy bacon, sour cream, garlic, and green onions.",
    "servings": 6,
    "servingsLabel": "servings",
    "prepMinutes": 15,
    "cookMinutes": 25,
    "totalMinutes": 40,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-mashed-baked-potatoes-ing-1",
            "raw": "2-3 chicken breasts",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-2",
            "raw": "5 lbs potatoes",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-3",
            "raw": "Fajita Seasoning",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-4",
            "raw": "1.5 cups sour cream",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-5",
            "raw": "1 cup milk",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-6",
            "raw": "4 green onions",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-7",
            "raw": "Salt and pepper to taste",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-8",
            "raw": "6-7 cloves garlic",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-9",
            "raw": "2 sticks butter",
            "scalable": true
          },
          {
            "id": "recipe-mashed-baked-potatoes-ing-10",
            "raw": "4 bacons",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-mashed-baked-potatoes-step-1",
            "text": "Cover peeled potatoes with 2 inches water in large pot, salt and boil until potatoes are easily pierced."
          },
          {
            "id": "recipe-mashed-baked-potatoes-step-2",
            "text": "Cook and season chicken, bacon."
          },
          {
            "id": "recipe-mashed-baked-potatoes-step-3",
            "text": "Combine all other ingredients warmed, and add into potatoes once cooked."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Dinner",
      "Lunch",
      "Side Dish"
    ],
    "categories": [
      "Potatoes",
      "Mains"
    ],
    "collectionIds": ["col-sides"],
    "tags": [
      "potatoes",
      "chicken",
      "bacon",
      "hearty"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-mashed-baked-potatoes.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-lemon-chicken",
    "title": "Lemon Chicken",
    "description": "Tender, pan-seared chicken breasts baked in a bright lemon-garlic butter herb sauce.",
    "servings": 4,
    "servingsLabel": "servings",
    "prepMinutes": 10,
    "cookMinutes": 30,
    "totalMinutes": 40,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-lemon-chicken-ing-1",
            "raw": "1 1/4 pounds boneless skinless chicken breasts",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-2",
            "raw": "1 tablespoon olive oil",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-3",
            "raw": "salt and pepper to taste",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-4",
            "raw": "1 teaspoon Italian seasoning",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-5",
            "raw": "3 tablespoons butter, melted",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-6",
            "raw": "1 teaspoon minced garlic",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-7",
            "raw": "1/4 cup chicken broth",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-8",
            "raw": "1/4 cup lemon juice",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-9",
            "raw": "1 tablespoon chopped parsley",
            "scalable": true
          },
          {
            "id": "recipe-lemon-chicken-ing-10",
            "raw": "lemon slices for serving, optional",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-lemon-chicken-step-1",
            "text": "Preheat the oven to 400 degrees. Season the chicken breasts on both sides with salt, pepper and the Italian seasoning."
          },
          {
            "id": "recipe-lemon-chicken-step-2",
            "text": "Heat the olive oil in a large pan over medium high heat. Add the chicken breasts and cook for 3-5 minutes on each side or until browned."
          },
          {
            "id": "recipe-lemon-chicken-step-3",
            "text": "Transfer the chicken to a baking dish."
          },
          {
            "id": "recipe-lemon-chicken-step-4",
            "text": "In a small bowl, mix together the butter, garlic, chicken broth and lemon juice. Pour the butter mixture over the chicken."
          },
          {
            "id": "recipe-lemon-chicken-step-5",
            "text": "Bake for 25 minutes or until chicken is cooked through. Bake time may vary depending on the thickness of your chicken breasts."
          },
          {
            "id": "recipe-lemon-chicken-step-6",
            "text": "Spoon the sauce on the bottom of the baking dish over the chicken, then sprinkle with parsley and serve. Garnish with lemon slices if desired."
          }
        ]
      }
    ],
    "notes": "- When I make this recipe I use chicken breasts that are about 1 inch thick. If you use thinner chicken breasts, be sure to decrease the bake time accordingly.",
    "cookLog": [],
    "courses": [
      "Dinner",
      "Lunch",
      "Side Dish"
    ],
    "categories": [
      "Poultry",
      "Quick & Easy"
    ],
    "collectionIds": ["col-mains"],
    "tags": [
      "chicken",
      "lemon",
      "skillet",
      "easy-dinner"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-lemon-chicken.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-bbq-mac-n-cheese",
    "title": "BBQ Mac N Cheese",
    "description": "Creamy homemade macaroni and cheese loaded with chicken, cornbread, and smoky barbecue sauce.",
    "servings": 6,
    "servingsLabel": "servings",
    "prepMinutes": 15,
    "cookMinutes": 25,
    "totalMinutes": 40,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-bbq-mac-n-cheese-ing-1",
            "raw": "4 cups milk",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-2",
            "raw": "6 tbsp butter",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-3",
            "raw": "6 tbsp flour",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-4",
            "raw": "1 lb elbow macaroni",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-5",
            "raw": "16 oz cheese",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-6",
            "raw": "Cornbread (to taste, make a box)",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-7",
            "raw": "1 tsp hot sauce",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-8",
            "raw": "Salt and pepper to taste",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-9",
            "raw": "2-3 chicken breasts",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-10",
            "raw": "4 green onions",
            "scalable": true
          },
          {
            "id": "recipe-bbq-mac-n-cheese-ing-11",
            "raw": "1/2 cup barbecue sauce",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-bbq-mac-n-cheese-step-1",
            "text": "Make roux with butter and flour in NONSTICK DEEP PAN, and whisk CONSTANTLY or it will burn, 2 minutes medium high."
          },
          {
            "id": "recipe-bbq-mac-n-cheese-step-2",
            "text": "Cook chicken."
          },
          {
            "id": "recipe-bbq-mac-n-cheese-step-3",
            "text": "SLOWLY add milk on medium low, then bring to a boil and turn back."
          },
          {
            "id": "recipe-bbq-mac-n-cheese-step-4",
            "text": "Cook 1 lb noodles in 4 quarts ish water."
          },
          {
            "id": "recipe-bbq-mac-n-cheese-step-5",
            "text": "Add cheese, hot sauce, salt and pepper to roux."
          },
          {
            "id": "recipe-bbq-mac-n-cheese-step-6",
            "text": "Add chicken and cornbread and cheese sauce to mac n cheese, optionally broil for 1-2 mins."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Dinner",
      "Lunch",
      "Side Dish"
    ],
    "categories": [
      "Pasta",
      "Comfort Food"
    ],
    "collectionIds": ["col-mains","col-sides"],
    "tags": [
      "bbq",
      "mac-and-cheese",
      "pasta",
      "comfort-food"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-bbq-mac-n-cheese.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-nashville-hot-chicken",
    "title": "Nashville Hot Chicken",
    "description": "Crispy double-dredged buttermilk fried chicken brushed with intensely spicy cayenne brown sugar oil.",
    "servings": 4,
    "servingsLabel": "servings",
    "prepMinutes": 20,
    "cookMinutes": 20,
    "totalMinutes": 40,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-nashville-hot-chicken-ing-1",
            "raw": "3 to 4 lb. chicken breasts",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-2",
            "raw": "Kosher salt",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-3",
            "raw": "Freshly ground black pepper",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-4",
            "raw": "2 cups whole milk or buttermilk",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-5",
            "raw": "3 large eggs",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-6",
            "raw": "1 tbsp. hot sauce",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-7",
            "raw": "2 c. all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-8",
            "raw": "2 tsp. paprika",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-9",
            "raw": "1 tsp. cayenne pepper",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-10",
            "raw": "4 cups vegetable oil, for frying",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-11",
            "raw": "4 tbsp. cayenne pepper",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-12",
            "raw": "2 tbsp. brown sugar",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-13",
            "raw": "1 tbsp. paprika",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-14",
            "raw": "1 tsp. garlic powder",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-15",
            "raw": "1 tsp. chili powder",
            "scalable": true
          },
          {
            "id": "recipe-nashville-hot-chicken-ing-16",
            "raw": "1 tsp. kosher salt",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-nashville-hot-chicken-step-1",
            "text": "In a large bowl, season chicken generously with salt and pepper. Cover with plastic wrap and let chill in fridge 3 hours or up to overnight."
          },
          {
            "id": "recipe-nashville-hot-chicken-step-2",
            "text": "Line a large rimmed baking sheet with a metal rack. In a shallow bowl, whisk together milk, eggs, and hot sauce. In another shallow bowl, whisk together flour, paprika, and cayenne. Pat chicken dry, then dredge in flour mixture, then milk mixture, then flour mixture again, and place on wire rack. Repeat until all chicken is breaded."
          },
          {
            "id": "recipe-nashville-hot-chicken-step-3",
            "text": "In a large pot, heat oil until a candy thermometer inserted into pot reads 350°F. Working in batches, fry chicken until golden, about 6 to 8 minutes. Scoop out 1/2 cup hot oil, and let remaining oil cool in pot before discarding."
          },
          {
            "id": "recipe-nashville-hot-chicken-step-4",
            "text": "Make spicy oil: In a large heatproof bowl, whisk together cayenne pepper, brown sugar, paprika, garlic powder, chili powder, and salt. Pour in reserved hot frying oil and whisk to combine. Brush over chicken before serving."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Dinner",
      "Lunch",
      "Side Dish"
    ],
    "categories": [
      "Poultry",
      "Southern"
    ],
    "collectionIds": ["col-mains"],
    "tags": [
      "fried-chicken",
      "spicy",
      "nashville-hot",
      "southern"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-nashville-hot-chicken.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-chicken-white-queso",
    "title": "Chicken White Queso",
    "description": "Velvety melted white American cheese dip simmered with seasoned chicken, green chiles, and cumin.",
    "servings": 8,
    "servingsLabel": "servings",
    "prepMinutes": 10,
    "cookMinutes": 15,
    "totalMinutes": 25,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-chicken-white-queso-ing-1",
            "raw": "2 chicken breasts",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-2",
            "raw": "Seasoning for chicken (onion powder, garlic powder, salt, pepper, cayenne pepper, chili powder, paprika) to taste",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-3",
            "raw": "1.5 lb White American Cheese",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-4",
            "raw": "3/4 cup of milk, add more or less based on desired consistency",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-5",
            "raw": "3 tbsp butter",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-6",
            "raw": "12 oz green chilies, canned",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-7",
            "raw": "3/4 tsp cumin and garlic powder",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-8",
            "raw": "Salt, pepper, and cayenne pepper to taste",
            "scalable": true
          },
          {
            "id": "recipe-chicken-white-queso-ing-9",
            "raw": "Plenty of tortilla chips",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-chicken-white-queso-step-1",
            "text": "Put butter, cheese, and milk over low heat until melted. Stir and scrape pot CONSISTENTLY or you will burn the cheese."
          },
          {
            "id": "recipe-chicken-white-queso-step-2",
            "text": "Sauté or cook small pieces of chicken in your desired way, with recommended seasoning or whatever seasoning you desire."
          },
          {
            "id": "recipe-chicken-white-queso-step-3",
            "text": "Add chiles, cumin, garlic powder, salt, pepper, cayenne pepper, and cooked chicken and continue stirring until all ingredients are warmed."
          },
          {
            "id": "recipe-chicken-white-queso-step-4",
            "text": "Serve and refrigerate for up to 3 days."
          }
        ]
      }
    ],
    "notes": "- I doubled this recipe for the potluck, so you can judge how much to make.\n- I buy the individually wrapped white American cheese and painstakingly unwrap each one because it's cheaper than the deli.",
    "cookLog": [],
    "courses": [
      "Appetizer",
      "Snack",
      "Breakfast"
    ],
    "categories": [
      "Dips & Sauces"
    ],
    "collectionIds": ["col-appetizers"],
    "tags": [
      "queso",
      "cheese-dip",
      "party",
      "mexican"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-chicken-white-queso.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-lazy-spanish-rice",
    "title": "Lazy Spanish Rice",
    "description": "Effortless, flavorful one-pot Spanish rice cooked in seasoned tomato broth.",
    "servings": 4,
    "servingsLabel": "servings",
    "prepMinutes": 5,
    "cookMinutes": 20,
    "totalMinutes": 25,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-lazy-spanish-rice-ing-1",
            "raw": "1 1/2 cups uncooked rice",
            "scalable": true
          },
          {
            "id": "recipe-lazy-spanish-rice-ing-2",
            "raw": "1 tablespoon onion powder",
            "scalable": true
          },
          {
            "id": "recipe-lazy-spanish-rice-ing-3",
            "raw": "1/2 tablespoon garlic powder",
            "scalable": true
          },
          {
            "id": "recipe-lazy-spanish-rice-ing-4",
            "raw": "2 tablespoons oil",
            "scalable": true
          },
          {
            "id": "recipe-lazy-spanish-rice-ing-5",
            "raw": "1 cup tomato sauce",
            "scalable": true
          },
          {
            "id": "recipe-lazy-spanish-rice-ing-6",
            "raw": "2 cups chicken broth (cost efficient: 2 cups water + 2 chicken bouillon cubes)",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-lazy-spanish-rice-step-1",
            "text": "Throw everything into a pot until rice simmers."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Side Dish",
      "Lunch",
      "Dinner"
    ],
    "categories": [
      "Grains & Rice"
    ],
    "collectionIds": ["col-sides"],
    "tags": [
      "rice",
      "spanish-rice",
      "easy-sides"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-lazy-spanish-rice.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-gordon-ramsay-potatoes",
    "title": "Crispy Smashed Potatoes",
    "description": "Ultra-silky mashed potatoes infused with infused garlic cream, rosemary, thyme, and fresh herbs.",
    "servings": 6,
    "servingsLabel": "servings",
    "prepMinutes": 15,
    "cookMinutes": 25,
    "totalMinutes": 40,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-gordon-ramsay-potatoes-ing-1",
            "raw": "5 lbs potatoes",
            "scalable": true
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-ing-2",
            "raw": "3/4 cup butter",
            "scalable": true
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-ing-3",
            "raw": "1 cup milk",
            "scalable": true
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-ing-4",
            "raw": "1 cup heavy cream",
            "scalable": true
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-ing-5",
            "raw": "2 garlic cloves",
            "scalable": true
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-ing-6",
            "raw": "2 tbsp finely chopped woody herbs: rosemary, thyme, sage",
            "scalable": true
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-ing-7",
            "raw": "2 tbsp finely chopped soft herbs: parsley, chives, dill",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-gordon-ramsay-potatoes-step-1",
            "text": "Bring a pan of salted water to the boil. Add the potatoes and cook for 15 minutes with the lid on."
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-step-2",
            "text": "For the garlic and herb mash, heat the butter in a small saucepan, add the garlic and woody herbs, and cook for 2-3 minutes. Pour in the milk and cream and bring to a gentle simmer. Add the soft herbs and cook for another 2-3 minutes."
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-step-3",
            "text": "When the potatoes are cooked, drain in a colander. Put them through a potato ricer as quickly as possible and return them to the saucepan."
          },
          {
            "id": "recipe-gordon-ramsay-potatoes-step-4",
            "text": "Pour over the flavoured cream and mix well. Season to taste with salt and pepper, stir again and serve."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Side Dish",
      "Lunch",
      "Dinner"
    ],
    "categories": [
      "Potatoes",
      "Holiday"
    ],
    "collectionIds": ["col-thanksgiving", "col-sides"],
    "tags": [
      "potatoes",
      "mash",
      "gordon-ramsay",
      "holiday"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-gordon-ramsay-potatoes.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-dinner-rolls",
    "title": "Dinner Rolls",
    "description": "Golden, cloud-soft yeast dinner rolls brushed with hot melted butter fresh from the oven.",
    "servings": 24,
    "servingsLabel": "rolls",
    "prepMinutes": 25,
    "cookMinutes": 15,
    "totalMinutes": 100,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-dinner-rolls-ing-1",
            "raw": "4-5 cups all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-dinner-rolls-ing-2",
            "raw": "2 tbsp rapid rise, instant yeast",
            "scalable": true
          },
          {
            "id": "recipe-dinner-rolls-ing-3",
            "raw": "1/3 cup granulated sugar",
            "scalable": true
          },
          {
            "id": "recipe-dinner-rolls-ing-4",
            "raw": "1 tsp salt",
            "scalable": true
          },
          {
            "id": "recipe-dinner-rolls-ing-5",
            "raw": "1 1/2 cups warm milk, 110 degrees",
            "scalable": true
          },
          {
            "id": "recipe-dinner-rolls-ing-6",
            "raw": "5 tbsp butter, softened",
            "scalable": true
          },
          {
            "id": "recipe-dinner-rolls-ing-7",
            "raw": "1 egg, room temperature",
            "scalable": true
          },
          {
            "id": "recipe-dinner-rolls-ing-8",
            "raw": "2 tbsp melted butter",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-dinner-rolls-step-1",
            "text": "Combine 3 cups of flour, yeast, sugar, salt, warm milk, butter, and egg in the bowl of a stand mixer."
          },
          {
            "id": "recipe-dinner-rolls-step-2",
            "text": "Attach the dough hook and turn the mixer on to the lowest speed and mix until flour is incorporated, scraping down the sides of the bowl as necessary."
          },
          {
            "id": "recipe-dinner-rolls-step-3",
            "text": "Increase speed to medium and beat for 2 minutes."
          },
          {
            "id": "recipe-dinner-rolls-step-4",
            "text": "Add 1/2 cup flour and blend with the dough hook until incorporated. Add another 1/2 cup flour and repeat, mixing at medium speed for another 2 minutes until a ball of dough is formed."
          },
          {
            "id": "recipe-dinner-rolls-step-5",
            "text": "Add additional flour as necessary. The dough should be slightly sticky and soft and pulling away from the edge of the bowl."
          },
          {
            "id": "recipe-dinner-rolls-step-6",
            "text": "Transfer the dough to a lightly greased bowl and cover with a towel or plastic wrap. Let rise for 30 minutes at room temperature."
          },
          {
            "id": "recipe-dinner-rolls-step-7",
            "text": "Remove the towel or plastic wrap and deflate the dough by punching down lightly."
          },
          {
            "id": "recipe-dinner-rolls-step-8",
            "text": "Pinch off pieces of the dough and form 24 rolls. You can weigh them to keep the rolls close to the same size. Mine were about 2 ounces each but this will vary depending on how much flour you added."
          },
          {
            "id": "recipe-dinner-rolls-step-9",
            "text": "Transfer the rolls to a lightly greased quarter baking sheet or 9 x 13 baking dish. Cover with a towel or plastic wrap and let rise for an additional 30 minutes at room temperature."
          },
          {
            "id": "recipe-dinner-rolls-step-10",
            "text": "Preheat oven to 375 degrees. Bake the rolls for 12 to 15 minutes or until golden brown and cooked through. If the rolls are getting too brown, just tent the rolls with foil."
          },
          {
            "id": "recipe-dinner-rolls-step-11",
            "text": "Remove rolls and brush hot rolls with the melted butter. Serve immediately or store cooled rolls in a plastic bag for up to 3 days."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Side Dish",
      "Baking",
      "Breakfast",
      "Snack",
      "Dinner"
    ],
    "categories": [
      "Breads & Rolls"
    ],
    "collectionIds": ["col-thanksgiving", "col-breads", "col-sides"],
    "tags": [
      "bread",
      "rolls",
      "baking",
      "holiday"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-dinner-rolls.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-slow-cooker-turkey-breast-with-aromatics",
    "title": "Slow Cooked Whole Turkey",
    "description": "Juicy slow cooked whole turkey infused with lemon, garlic, and fresh herb aromatics.",
    "servings": 8,
    "servingsLabel": "servings",
    "prepMinutes": 20,
    "cookMinutes": 420,
    "totalMinutes": 440,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-1",
            "raw": "Whole turkey",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-2",
            "raw": "Juice of 1 lemon",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-3",
            "raw": "1 head of garlic, cut in half horizontally",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-4",
            "raw": "1 onion (brown, yellow or white), unpeeled, cut in half",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-5",
            "raw": "1/2 yellow onion, peeled and quartered",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-6",
            "raw": "Tops and bottoms of a bunch of celery",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-7",
            "raw": "1 to 2 carrots",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-8",
            "raw": "1 bunch of parsley",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-9",
            "raw": "5 sprigs of thyme (or 2 tsp dried thyme leaves)",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-10",
            "raw": "Several sprigs of fresh rosemary",
            "scalable": true
          }
        ]
      },
      {
        "heading": "Rub",
        "items": [
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-11",
            "raw": "1 1/2 tsp garlic powder",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-12",
            "raw": "1 1/2 tsp onion powder",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-13",
            "raw": "1 tsp paprika",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-14",
            "raw": "2 tsp salt (skip if the turkey is brined)",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-15",
            "raw": "5 grinds of black pepper",
            "scalable": true
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-ing-16",
            "raw": "1 1/2 to 2 tbsp olive oil or melted butter",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "heading": "Prep",
        "steps": [
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-1",
            "text": "**Thaw and de-chill.** If frozen, thaw in the refrigerator in a pan to catch leaks (about 5 hours per pound). For a faster thaw, use a tub of cold water and change it often. Take the turkey out of the fridge 1 to 2 hours before cooking so it cooks more evenly."
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-2",
            "text": "**Prep the turkey.** Remove it from the packaging and check for any giblets or neck. Rinse it, pluck any stray feathers, and pat it very dry with paper towels."
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-3",
            "text": "**Mix the rub.** Combine the rub ingredients in a bowl into a wet paste."
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-4",
            "text": "**Add lemon and rub.** Squeeze lemon juice over the turkey, then slather it all over with the rub, using most of it on the sides and top."
          }
        ]
      },
      {
        "heading": "Cook",
        "steps": [
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-5",
            "text": "**Build the aromatics.** Stuff the turkey with the garlic, halved onion, quartered onion, celery, carrots, parsley and thyme. Place any aromatics that do not fit in the slow cooker. Set the turkey breast on top."
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-6",
            "text": "**Add rosemary.** Tuck a few rosemary sprigs on and around the turkey."
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-7",
            "text": "**Slow cook.** Cook on low for 6 to 7 hours. Check that the thickest part of the breast reaches 165°F (74°C) on a meat thermometer."
          },
          {
            "id": "recipe-slow-cooker-turkey-breast-with-aromatics-step-8",
            "text": "**Serve.** Serve immediately with gravy on the side."
          }
        ]
      }
    ],
    "notes": "Cook Times (on low):\n- 2 lb: 5 hours\n- 4 to 6 lb: 6 to 7 hours\n- 8 to 10 lb: 8 to 9 hours",
    "cookLog": [],
    "courses": [
      "Dinner",
      "Holiday"
    ],
    "categories": [
      "Poultry",
      "Slow Cooker"
    ],
    "collectionIds": ["col-thanksgiving", "col-mains"],
    "tags": [
      "turkey",
      "slow-cooker",
      "thanksgiving",
      "holiday"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-slow-cooker-turkey-breast-with-aromatics.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-turkey-gravy",
    "title": "Turkey Gravy",
    "description": "Rich, velvety homemade gravy made from roasted pan drippings, seasoned flour roux, and cracked black pepper.",
    "servings": 8,
    "servingsLabel": "servings",
    "prepMinutes": 10,
    "cookMinutes": 10,
    "totalMinutes": 20,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-turkey-gravy-ing-1",
            "raw": "1/2 cup butter (can use hard margarine)",
            "scalable": true
          },
          {
            "id": "recipe-turkey-gravy-ing-2",
            "raw": "1/2 cup all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-turkey-gravy-ing-3",
            "raw": "3 tablespoons all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-turkey-gravy-ing-4",
            "raw": "1/2 teaspoon black pepper (more is better, I use freshly ground pepper)",
            "scalable": true
          },
          {
            "id": "recipe-turkey-gravy-ing-5",
            "raw": "4 cups pan drippings (or see options below the recipe)",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-turkey-gravy-step-1",
            "text": "Drain the pan drippings for the roasted turkey through a fine strainer. Let sit and then remove any fat from the top of the drippings."
          },
          {
            "id": "recipe-turkey-gravy-step-2",
            "text": "Add in chicken broth or water to make 4 cups if necessary."
          },
          {
            "id": "recipe-turkey-gravy-step-3",
            "text": "In a medium saucepan, melt margarine or butter. Add in lots of black pepper. Add in 1/2 cup flour plus 3 tablespoons; constantly whisk for about 3 minutes over low heat."
          },
          {
            "id": "recipe-turkey-gravy-step-4",
            "text": "Slowly add in the 4 cups turkey broth/drippings; whisk constantly over medium-low heat until bubbly and thickened (about 3 minutes)."
          },
          {
            "id": "recipe-turkey-gravy-step-5",
            "text": "Use right away or keep warm over lowest heat setting, whisk again before serving."
          }
        ]
      }
    ],
    "notes": "To make this gravy using all chicken broth, prepare as directed using 4 cups low sodium chicken broth and 1 tablespoon chicken bouillon powder - or you may add in low sodium chicken broth, omitting bouillon powder, to pan drippings to make up 4 cups.",
    "cookLog": [],
    "courses": [
      "Sauces & Gravies"
    ],
    "categories": [
      "Holiday",
      "Sauces"
    ],
    "collectionIds": ["col-thanksgiving","col-sides"],
    "tags": [
      "gravy",
      "turkey",
      "sauce",
      "holiday"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-turkey-gravy.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-broccoli-with-garlic-butter-cashews",
    "title": "Broccoli with Garlic Butter & Cashews",
    "description": "Crisp-tender fresh steamed broccoli tossed in a savory sweet-soy garlic butter glaze and crunchy salted cashews.",
    "servings": 4,
    "servingsLabel": "servings",
    "prepMinutes": 10,
    "cookMinutes": 10,
    "totalMinutes": 20,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-1",
            "raw": "1 1/2 pounds fresh broccoli, cut into bite size pieces",
            "scalable": true
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-2",
            "raw": "1/3 cup butter",
            "scalable": true
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-3",
            "raw": "1 tablespoon brown sugar",
            "scalable": true
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-4",
            "raw": "3 tablespoons soy sauce",
            "scalable": true
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-5",
            "raw": "2 teaspoons white vinegar",
            "scalable": true
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-6",
            "raw": "1/4 teaspoon ground black pepper",
            "scalable": true
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-7",
            "raw": "2 cloves garlic, minced",
            "scalable": true
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-ing-8",
            "raw": "1/3 cup chopped salted cashews",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-step-1",
            "text": "Place the broccoli into a large pot with about 1 inch of water in the bottom. Bring to a boil, and cook for 7 minutes, or until tender but still crisp. Drain, and arrange broccoli on a serving platter."
          },
          {
            "id": "recipe-broccoli-with-garlic-butter-cashews-step-2",
            "text": "While the broccoli is cooking, melt the butter in a small skillet over medium heat. Mix in the brown sugar, soy sauce, vinegar, pepper and garlic. Bring to a boil, then remove from the heat. Mix in the cashews, and pour the sauce over the broccoli. Serve immediately."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Side Dish",
      "Lunch",
      "Dinner"
    ],
    "categories": [
      "Vegetables"
    ],
    "collectionIds": ["col-thanksgiving", "col-sides"],
    "tags": [
      "broccoli",
      "vegetables",
      "cashews",
      "quick-side"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-broccoli-with-garlic-butter-cashews.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-bisquick-sausage-balls",
    "title": "Sausage Cheese Balls",
    "description": "Crispy, savory baked party bites made with sharp cheddar cheese, hot sausage, and baking mix.",
    "servings": 24,
    "servingsLabel": "balls",
    "prepMinutes": 15,
    "cookMinutes": 30,
    "totalMinutes": 45,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-bisquick-sausage-balls-ing-1",
            "raw": "1 lb hot sausage",
            "scalable": true
          },
          {
            "id": "recipe-bisquick-sausage-balls-ing-2",
            "raw": "1 lb sage sausage",
            "scalable": true
          },
          {
            "id": "recipe-bisquick-sausage-balls-ing-3",
            "raw": "2 lb cheddar cheese",
            "scalable": true
          },
          {
            "id": "recipe-bisquick-sausage-balls-ing-4",
            "raw": "4 cups Bisquick",
            "scalable": true
          },
          {
            "id": "recipe-bisquick-sausage-balls-ing-5",
            "raw": "2 tbsp Worcestershire sauce",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-bisquick-sausage-balls-step-1",
            "text": "Preheat the oven to 300°F (150°C). Grease baking sheets."
          },
          {
            "id": "recipe-bisquick-sausage-balls-step-2",
            "text": "Mix baking mix, Cheddar cheese, sage-flavored pork sausage, and hot pork sausage together in a large bowl."
          },
          {
            "id": "recipe-bisquick-sausage-balls-step-3",
            "text": "Form sausage mixture into 1 1/2-inch balls; arrange on the prepared baking sheets."
          },
          {
            "id": "recipe-bisquick-sausage-balls-step-4",
            "text": "Bake in the preheated oven until cooked through in the center and browned on the outside, 25 to 30 minutes."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Appetizer",
      "Snack",
      "Breakfast"
    ],
    "categories": [
      "Appetizers"
    ],
    "collectionIds": ["col-thanksgiving", "col-appetizers"],
    "tags": [
      "sausage-balls",
      "appetizer",
      "party-food",
      "cheddar"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-bisquick-sausage-balls.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-cheesecake-factory-brown-bread",
    "title": "Molasses Brown Bread",
    "description": "Sweet, soft restaurant-style honey whole wheat molasses baguettes sprinkled with rolled oats.",
    "servings": 18,
    "servingsLabel": "slices",
    "prepMinutes": 30,
    "cookMinutes": 30,
    "totalMinutes": 150,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-1",
            "raw": "1 3/4 cups whole milk, warmed to 100-110 F",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-2",
            "raw": "2 tablespoons brown sugar",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-3",
            "raw": "1 pack active dry yeast (2 1/4 teaspoons from jar)",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-4",
            "raw": "1/4 cup molasses",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-5",
            "raw": "1/4 cup honey",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-6",
            "raw": "1/4 cup butter, softened",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-7",
            "raw": "2 cups whole wheat flour",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-8",
            "raw": "2 1/4 cups all-purpose flour",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-9",
            "raw": "1 tablespoon instant coffee powder",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-10",
            "raw": "1 tablespoon unsweetened cocoa powder",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-11",
            "raw": "1 1/2 teaspoons salt",
            "scalable": true
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-ing-12",
            "raw": "1/4 cup-ish rolled oats for the top",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-1",
            "text": "To the bowl of a stand mixer, add the warm milk, brown sugar, and yeast. Stir to combine and allow the yeast to become frothy for about 5 minutes."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-2",
            "text": "Once the yeast is ready, add the molasses, honey, butter, wheat flour, 1 1/2 cups of all-purpose flour, instant coffee powder, cocoa powder, and salt."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-3",
            "text": "Using the dough hook attachment, mix on low speed until everything has come together to form the dough, about 2-3 minutes. At this point assess if you want to add additional all purpose flour. If additional flour is added, do so 1/4 cup at a time. Mix until combined."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-4",
            "text": "Increase the speed to medium and allow the dough to be worked for 3-4 minutes. This step helps to develop the gluten and strengthens the dough. The dough should still be slightly sticky but easy to handle with lightly oiled hands."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-5",
            "text": "Remove the dough from the stand mixer and place into a lightly oiled bowl. Cover with plastic wrap then allow the dough to rise for about an hour."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-6",
            "text": "Once the dough has about doubled in size, remove it from the bowl and cut it into thirds. Pound the air out of all the loaves and shape them into loose rounds. Place the loaves into separate lightly oiled bowls and cover them."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-7",
            "text": "Allow your loaves to rest for 30-45 minutes, until they have grown nearly double in size."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-8",
            "text": "Remove your dough balls from their bowls and place them, smooth side down, onto a lightly floured surface. Stretch each dough ball out slightly and roll into 3 baguette shapes, about 8 inches long. Be sure to secure the seam at the bottom of each loaf so they don't come undone while proofing and baking."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-9",
            "text": "Place the formed loaves onto a baking sheet lined with parchment paper, leaving at least a 4 inch gap between the loaves. Cover and let the loaves proof until they are double in size. Depending on the temperature of the room they are in, this time may vary anywhere from 30 minutes to 1:30. Set a 30 minute timer and check the loaves every 15 minutes after your initial timer."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-10",
            "text": "While the loaves are proofing, preheat the oven to 375°F."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-11",
            "text": "Once the loaves are proofed and ready to bake, brush the tops of each loaf with water and sprinkle the rolled oats on top. Bake the loaves for 20-30 minutes. The internal temperature of each loaf should reach 190°F."
          },
          {
            "id": "recipe-cheesecake-factory-brown-bread-step-12",
            "text": "Once the loaves have finished baking, remove them from the oven and allow them to cool at least 20 minutes before cutting into them."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Baking",
      "Breakfast",
      "Snack",
      "Side Dish"
    ],
    "categories": [
      "Breads & Rolls"
    ],
    "collectionIds": ["col-breads"],
    "tags": [
      "brown-bread",
      "cheesecake-factory",
      "baking",
      "bread"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-cheesecake-factory-brown-bread.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-cold-brew-thai-tea",
    "title": "Cold Brew Thai Tea",
    "description": "Rich and creamy sweet iced Thai tea brewed smooth overnight with spiced black tea and heavy cream.",
    "servings": 12,
    "servingsLabel": "servings",
    "prepMinutes": 15,
    "cookMinutes": 0,
    "totalMinutes": 480,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-cold-brew-thai-tea-ing-1",
            "raw": "14.5 cups cold water",
            "scalable": true
          },
          {
            "id": "recipe-cold-brew-thai-tea-ing-2",
            "raw": "1.5 cups hot water",
            "scalable": true
          },
          {
            "id": "recipe-cold-brew-thai-tea-ing-3",
            "raw": "1/4 cup + 1 tbsp Thai tea mix",
            "scalable": true
          },
          {
            "id": "recipe-cold-brew-thai-tea-ing-4",
            "raw": "1.5 cups sugar",
            "scalable": true
          },
          {
            "id": "recipe-cold-brew-thai-tea-ing-5",
            "raw": "1 cup heavy whipping cream",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-cold-brew-thai-tea-step-1",
            "text": "Cool 14.5 cups water, add Thai tea mix."
          },
          {
            "id": "recipe-cold-brew-thai-tea-step-2",
            "text": "Steep for 6-12 hours."
          },
          {
            "id": "recipe-cold-brew-thai-tea-step-3",
            "text": "Drain Thai tea mix using cheesecloth."
          },
          {
            "id": "recipe-cold-brew-thai-tea-step-4",
            "text": "Dissolve sugar in hot water, then add the syrup and mix well."
          },
          {
            "id": "recipe-cold-brew-thai-tea-step-5",
            "text": "Stir in whipping cream as long as the tea is relatively cool so the dairy doesn't curdle with heat."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Beverages",
      "Drinks",
      "Snack",
      "Breakfast"
    ],
    "categories": [
      "Tea & Drinks"
    ],
    "collectionIds": ["col-drinks"],
    "tags": [
      "thai-tea",
      "cold-brew",
      "iced-tea",
      "beverages"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-cold-brew-thai-tea.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-texas-roadhouse-butter",
    "title": "Cinnamon Honey Butter",
    "description": "Whipped restaurant-style sweet honey cinnamon butter for warm dinner rolls.",
    "servings": 8,
    "servingsLabel": "servings",
    "prepMinutes": 5,
    "cookMinutes": 0,
    "totalMinutes": 5,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-texas-roadhouse-butter-ing-1",
            "raw": "1/2 cup salted butter (softened)",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-butter-ing-2",
            "raw": "1/4 cup powdered sugar",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-butter-ing-3",
            "raw": "1 tablespoon honey",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-butter-ing-4",
            "raw": "1/2 teaspoon pure vanilla extract",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-butter-ing-5",
            "raw": "1 1/2 teaspoons ground cinnamon",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-butter-ing-6",
            "raw": "1/8 teaspoon sea salt",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-texas-roadhouse-butter-step-1",
            "text": "Beat all together."
          }
        ]
      }
    ],
    "cookLog": [],
    "courses": [
      "Condiments"
    ],
    "categories": [
      "Spreads & Butters"
    ],
    "collectionIds": ["col-sides", "col-appetizers"],
    "tags": [
      "butter",
      "cinnamon-butter",
      "texas-roadhouse",
      "spread"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-texas-roadhouse-butter.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  },
  {
    "id": "recipe-texas-roadhouse-rolls",
    "title": "Honey Yeast Rolls",
    "description": "Iconic sweet, buttery, pillow-soft square yeast rolls brushed with melted golden butter.",
    "servings": 24,
    "servingsLabel": "rolls",
    "prepMinutes": 30,
    "cookMinutes": 15,
    "totalMinutes": 120,
    "ingredientGroups": [
      {
        "items": [
          {
            "id": "recipe-texas-roadhouse-rolls-ing-1",
            "raw": "1 packet active dry yeast",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-rolls-ing-2",
            "raw": "1 1/4 cups warm milk (about 105-110°F)",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-rolls-ing-3",
            "raw": "1/3 cup granulated sugar",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-rolls-ing-4",
            "raw": "1/4 cup unsalted butter, room temperature (1/2 stick)",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-rolls-ing-5",
            "raw": "1 large egg, room temperature",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-rolls-ing-6",
            "raw": "1 teaspoon kosher salt",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-rolls-ing-7",
            "raw": "3 1/2 - 4 cups all-purpose flour, plus more for kneading",
            "scalable": true
          },
          {
            "id": "recipe-texas-roadhouse-rolls-ing-8",
            "raw": "3 tablespoons unsalted butter, melted",
            "scalable": true
          }
        ]
      }
    ],
    "directionGroups": [
      {
        "steps": [
          {
            "id": "recipe-texas-roadhouse-rolls-step-1",
            "text": "In a small bowl, add milk and sugar, sprinkle yeast over it."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-2",
            "text": "Let the yeast set until foamy, about 5 minutes."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-3",
            "text": "Add the yeast mixture to large mixing bowl. Then add 1/4 cup butter, egg, salt and 2 cups flour. Beat the mixture on medium speed until batter is smooth."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-4",
            "text": "Gradually add flour until soft ball of dough forms. Then increase speed on mixer to medium high and beat for 2-3 minutes longer. Dough should be tacky, but not sticky. If too sticky, add more flour 1 tablespoon at a time."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-5",
            "text": "Lightly grease large bowl and place dough in ball, turning once to coat. Cover the bowl with clean dish towel and set in warm place to rise until doubled in size, about 45-60 minutes."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-6",
            "text": "Punch the dough down gently. Lightly flour work surface and turn dough out of bowl. Knead lightly if necessary."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-7",
            "text": "Let set a few minutes while you prepare the baking sheets with a silicone mat or by spraying with non-stick cooking spray."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-8",
            "text": "Roll dough out to 12x8 inch rectangle, 1/2 inch thick."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-9",
            "text": "Cut the dough into even pieces using a sharp knife so you have 24-30 pieces of dough."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-10",
            "text": "Transfer rolls to prepared baking sheets. Cover with dish towel and let rise in a warm place until almost doubled in size, about 45-60 minutes."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-11",
            "text": "About 20 minutes prior to rising being done, preheat oven to 350°F."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-12",
            "text": "Place the rolls in the preheated oven at 350°F. Bake rolls for 12-15 minutes or until golden brown."
          },
          {
            "id": "recipe-texas-roadhouse-rolls-step-13",
            "text": "Remove from oven and brush with melted butter."
          }
        ]
      }
    ],
    "notes": "- Makes 24-30 square rolls",
    "cookLog": [],
    "courses": [
      "Side Dish",
      "Baking",
      "Breakfast",
      "Snack",
      "Dinner"
    ],
    "categories": [
      "Breads & Rolls"
    ],
    "collectionIds": ["col-breads","col-sides"],
    "tags": [
      "rolls",
      "texas-roadhouse",
      "yeast-bread",
      "baking"
    ],
    "rating": 5,
    "favorite": false,
    "photoIds": ["/recipe-photos/recipe-texas-roadhouse-rolls.webp"],
    "createdAt": "2026-11-13T12:00:00Z",
    "updatedAt": "2026-11-13T12:00:00Z",
    "schemaVersion": 1
  }
];
