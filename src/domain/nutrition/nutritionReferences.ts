import type { NutrientProfile } from "./nutritionCalculator";

export interface NutritionReference {
  nutrients: NutrientProfile;
  cupGrams?: number;
  pieceGrams?: number;
  fdcId?: number;
}

// USDA FoodData Central values per 100 g. The fdcId identifies the source food.
// Household weights follow USDA portions where available.
export const NUTRITION_REFERENCES: Readonly<Record<string, NutritionReference>> = {
  "white chocolate": { fdcId: 167571, cupGrams: 170, nutrients: { calories: 539, protein: 5.87, fat: 32.09, carbs: 59.24, fiber: 0.2, sugar: 59, sodium: 90 } },
  "marshmallows": { fdcId: 167995, cupGrams: 50, nutrients: { calories: 318, protein: 1.8, fat: 0.2, carbs: 81.3, fiber: 0.1, sugar: 57.56, sodium: 80 } },
  "chocolate chips": { fdcId: 167976, cupGrams: 173, nutrients: { calories: 480, protein: 4.2, fat: 30, carbs: 63.9, fiber: 5.9, sugar: 54.5, sodium: 11 } },
  "lemon zest": { fdcId: 167749, cupGrams: 96, nutrients: { calories: 47, protein: 1.5, fat: 0.3, carbs: 16, fiber: 10.6, sugar: 4.17, sodium: 6 } },
  "sour cream": { fdcId: 171257, cupGrams: 230, nutrients: { calories: 198, protein: 2.44, fat: 19.35, carbs: 4.63, fiber: 0, sugar: 3.41, sodium: 31 } },
  "crushed tomatoes": { fdcId: 170051, cupGrams: 240, nutrients: { calories: 16, protein: 0.79, fat: 0.25, carbs: 3.47, fiber: 1.9, sugar: 2.55, sodium: 115 } },
  "chili powder": { fdcId: 171319, cupGrams: 129.6, nutrients: { calories: 282, protein: 13.46, fat: 14.28, carbs: 49.7, fiber: 34.8, sugar: 7.19, sodium: 2867 } },
  "dried oregano": { fdcId: 171328, cupGrams: 48, nutrients: { calories: 265, protein: 9, fat: 4.28, carbs: 68.92, fiber: 42.5, sugar: 4.09, sodium: 25 } },
  "canned black beans": { fdcId: 175238, cupGrams: 240, nutrients: { calories: 91, protein: 6.03, fat: 0.29, carbs: 16.55, fiber: 6.9, sugar: 0.23, sodium: 138 } },
  "corn kernels": { fdcId: 169999, cupGrams: 149, nutrients: { calories: 96, protein: 3.41, fat: 1.5, carbs: 20.98, fiber: 2.4, sugar: 4.54, sodium: 1 } },
  "white hominy": { fdcId: 169701, cupGrams: 165, nutrients: { calories: 72, protein: 1.48, fat: 0.88, carbs: 14.26, fiber: 2.5, sugar: 1.51, sodium: 267 } },
  "green chiles": { fdcId: 170426, cupGrams: 136, nutrients: { calories: 21, protein: 0.9, fat: 0.1, carbs: 5.1, fiber: 1.3, sugar: 3.12, sodium: 1173 } },
  "cilantro": { fdcId: 169997, cupGrams: 16, nutrients: { calories: 23, protein: 2.13, fat: 0.52, carbs: 3.67, fiber: 2.8, sugar: 0.87, sodium: 46 } },
  "tortilla chips": { fdcId: 167558, cupGrams: 56, nutrients: { calories: 472, protein: 7.1, fat: 20.68, carbs: 67.78, fiber: 5.4, sugar: 0.78, sodium: 328 } },
  "avocado": { fdcId: 171705, pieceGrams: 150, cupGrams: 146, nutrients: { calories: 160, protein: 2, fat: 14.66, carbs: 8.53, fiber: 6.7, sugar: 0.66, sodium: 7 } },
  "monterey jack cheese": { fdcId: 170844, cupGrams: 113, nutrients: { calories: 373, protein: 24.48, fat: 30.28, carbs: 0.68, fiber: 0, sugar: 0.5, sodium: 600 } },
  "green onions": { fdcId: 170005, pieceGrams: 15, cupGrams: 100, nutrients: { calories: 32, protein: 1.83, fat: 0.19, carbs: 7.34, fiber: 2.6, sugar: 2.33, sodium: 16 } },
  "bacon": { fdcId: 168322, pieceGrams: 11.5, nutrients: { calories: 468, protein: 33.92, fat: 35.09, carbs: 1.7, fiber: 0, sugar: 0, sodium: 1684 } },
  "parsley": { fdcId: 170416, cupGrams: 60, nutrients: { calories: 36, protein: 2.97, fat: 0.79, carbs: 6.33, fiber: 3.3, sugar: 0.85, sodium: 56 } },
  "hot sauce": { fdcId: 174527, cupGrams: 225.6, nutrients: { calories: 11, protein: 0.51, fat: 0.37, carbs: 1.75, fiber: 0.3, sugar: 1.26, sodium: 2643 } },
  "prepared cornbread": { fdcId: 174909, pieceGrams: 60, nutrients: { calories: 330, protein: 6.59, fat: 9.58, carbs: 54.46, fiber: 2.3, sugar: 16.05, sodium: 599 } },
  "barbecue sauce": { fdcId: 174523, cupGrams: 272, nutrients: { calories: 172, protein: 0.82, fat: 0.63, carbs: 40.77, fiber: 0.9, sugar: 33.24, sodium: 1027 } },
  "paprika": { fdcId: 171329, cupGrams: 110.4, nutrients: { calories: 282, protein: 14.14, fat: 12.89, carbs: 53.99, fiber: 34.9, sugar: 10.34, sodium: 68 } },
  "cayenne pepper": { fdcId: 170932, cupGrams: 86.4, nutrients: { calories: 318, protein: 12.01, fat: 17.27, carbs: 56.63, fiber: 27.2, sugar: 10.34, sodium: 30 } },
  "garlic powder": { fdcId: 171325, cupGrams: 148.8, nutrients: { calories: 331, protein: 16.55, fat: 0.73, carbs: 72.73, fiber: 9, sugar: 2.43, sodium: 60 } },
  "onion powder": { fdcId: 171327, cupGrams: 115.2, nutrients: { calories: 341, protein: 10.41, fat: 1.04, carbs: 79.12, fiber: 15.2, sugar: 6.63, sodium: 73 } },
  "american cheese": { fdcId: 171290, cupGrams: 113, nutrients: { calories: 371, protein: 18.13, fat: 31.79, carbs: 3.7, fiber: 0, sugar: 2.26, sodium: 1671 } },
  "cumin": { fdcId: 170923, cupGrams: 100.8, nutrients: { calories: 375, protein: 17.81, fat: 22.27, carbs: 44.24, fiber: 10.5, sugar: 2.25, sodium: 168 } },
  "tomato sauce": { fdcId: 170054, cupGrams: 245, nutrients: { calories: 24, protein: 1.2, fat: 0.3, carbs: 5.31, fiber: 1.5, sugar: 3.56, sodium: 474 } },
  "rosemary": { fdcId: 173473, cupGrams: 34, nutrients: { calories: 131, protein: 3.31, fat: 5.86, carbs: 20.7, fiber: 14.1, sugar: 0, sodium: 26 } },
  "thyme": { fdcId: 173470, cupGrams: 38.4, nutrients: { calories: 101, protein: 5.56, fat: 1.68, carbs: 24.45, fiber: 14, sugar: 0, sodium: 9 } },
  "sage": { fdcId: 170935, cupGrams: 33.6, nutrients: { calories: 315, protein: 10.63, fat: 12.75, carbs: 60.73, fiber: 40.3, sugar: 1.71, sodium: 11 } },
  "chives": { fdcId: 169994, cupGrams: 48, nutrients: { calories: 30, protein: 3.27, fat: 0.73, carbs: 4.35, fiber: 2.5, sugar: 1.85, sodium: 3 } },
  "dill": { fdcId: 172233, cupGrams: 9, nutrients: { calories: 43, protein: 3.46, fat: 1.12, carbs: 7.02, fiber: 2.1, sugar: 0, sodium: 61 } },
  "active dry yeast": { fdcId: 175043, cupGrams: 192, pieceGrams: 7, nutrients: { calories: 325, protein: 40.44, fat: 7.61, carbs: 41.22, fiber: 26.9, sugar: 0, sodium: 51 } },
  "cooked turkey": { fdcId: 171479, nutrients: { calories: 189, protein: 28.55, fat: 7.39, carbs: 0.06, fiber: 0, sugar: 0, sodium: 103 } },
  "celery": { fdcId: 169988, pieceGrams: 40, cupGrams: 101, nutrients: { calories: 14, protein: 0.69, fat: 0.17, carbs: 2.97, fiber: 1.6, sugar: 1.34, sodium: 80 } },
  "chicken stock": { fdcId: 172884, cupGrams: 240, nutrients: { calories: 36, protein: 2.52, fat: 1.2, carbs: 3.53, fiber: 0, sugar: 1.58, sodium: 143 } },
  "broccoli": { fdcId: 170379, cupGrams: 91, nutrients: { calories: 34, protein: 2.82, fat: 0.37, carbs: 6.64, fiber: 2.6, sugar: 1.7, sodium: 33 } },
  "white vinegar": { fdcId: 172237, cupGrams: 238, nutrients: { calories: 18, protein: 0, fat: 0, carbs: 0.04, fiber: 0, sugar: 0.04, sodium: 2 } },
  "cashews": { fdcId: 169421, cupGrams: 137, nutrients: { calories: 574, protein: 15.31, fat: 46.35, carbs: 32.69, fiber: 3, sugar: 5.01, sodium: 640 } },
  "pork sausage": { fdcId: 172934, pieceGrams: 25, nutrients: { calories: 288, protein: 15.39, fat: 24.8, carbs: 0.93, fiber: 0, sugar: 0.93, sodium: 739 } },
  "worcestershire sauce": { fdcId: 171610, cupGrams: 275, nutrients: { calories: 77, protein: 0, fat: 0, carbs: 19.17, fiber: 0, sugar: 10.03, sodium: 1300 } },
  "molasses": { fdcId: 168820, cupGrams: 337, nutrients: { calories: 290, protein: 0, fat: 0.1, carbs: 74.73, fiber: 0, sugar: 74.72, sodium: 37 } },
  "instant coffee powder": { fdcId: 171893, cupGrams: 48, nutrients: { calories: 353, protein: 12.2, fat: 0.5, carbs: 75.4, fiber: 0, sugar: 0, sodium: 37 } },
  "brewed black tea": { fdcId: 173227, cupGrams: 237, nutrients: { calories: 1, protein: 0, fat: 0, carbs: 0.3, fiber: 0, sugar: 0, sodium: 3 } },
  "raw chicken breast": { fdcId: 171509, pieceGrams: 174, nutrients: { calories: 108, protein: 20.32, fat: 3, carbs: 0, fiber: 0, sugar: 0, sodium: 173 } },
  "cooked chicken breast": { fdcId: 171477, pieceGrams: 140, cupGrams: 140, nutrients: { calories: 165, protein: 31.02, fat: 3.57, carbs: 0, fiber: 0, sugar: 0, sodium: 74 } },
  "heavy cream": { fdcId: 170859, cupGrams: 238, nutrients: { calories: 340, protein: 2.84, fat: 36.08, carbs: 2.84, fiber: 0, sugar: 2.92, sodium: 27 } },
  // Kellogg SmartLabel 00038000199943. The label uses 40 g per 1 1/2 cups.
  "crispy rice cereal": { cupGrams: 80 / 3, nutrients: { calories: 375, protein: 7.5, fat: 0, carbs: 90, fiber: 0, sugar: 10, sodium: 500 } },
  // Bisquick Original package label. The label uses 40 g per 1/3 cup.
  "bisquick": { cupGrams: 120, nutrients: { calories: 375, protein: 7.5, fat: 7.5, carbs: 70, fiber: 0, sugar: 7.5, sodium: 1150 } },
  // Blends used for unmeasured seasonings in the bundled recipes.
  "salt and pepper": { nutrients: { calories: 36, protein: 1.5, fat: 0.5, carbs: 9, fiber: 3.6, sugar: 0, sodium: 33221 } },
  "fajita seasoning": { nutrients: { calories: 250, protein: 7, fat: 5, carbs: 45, fiber: 15, sugar: 7, sodium: 16000 } },
  "cumin and garlic powder": { nutrients: { calories: 348, protein: 17.1, fat: 9.3, carbs: 63.1, fiber: 9.6, sugar: 2.4, sodium: 103 } },
  "woody herbs": { nutrients: { calories: 182, protein: 6.4, fat: 6.8, carbs: 33.1, fiber: 22.8, sugar: 0.6, sodium: 15 } },
  "soft herbs": { nutrients: { calories: 36, protein: 3.2, fat: 0.8, carbs: 5.9, fiber: 2.7, sugar: 0.9, sodium: 40 } },
  "italian seasoning": { cupGrams: 48, nutrients: { calories: 265, protein: 9, fat: 4.3, carbs: 68.9, fiber: 42.5, sugar: 4.1, sodium: 25 } },
  // Alcohol-based lemon extract, estimated using the generic extract profile.
  "lemon extract": { cupGrams: 208, nutrients: { calories: 288, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, sodium: 0 } }
};
