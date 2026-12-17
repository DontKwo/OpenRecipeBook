import type { DictionaryIngredient } from "../recipe/types";

const DESCRIPTOR_WORDS: Set<string> = new Set([
  "chopped",
  "diced",
  "minced",
  "softened",
  "melted",
  "packed",
  "sifted",
  "divided",
  "room",
  "temperature",
  "fresh",
  "large",
  "medium",
  "small",
  "peeled",
  "trimmed",
  "crushed",
  "sliced",
  "grated",
  "shredded",
  "cooked",
  "warm",
  "cold",
  "finely",
  "coarsely",
  "thinly",
  "thickly",
  "extra",
  "virgin",
  "uncooked",
  "whole",
  "salted",
  "unsalted",
  "stick",
  "sticks",
  "of",
  "can",
  "cans",
  "condensed",
  "grind",
  "grinds"
]);

const IRREGULAR_PLURALS: Record<string, string> = {
  tomatoes: "tomato",
  potatoes: "potato",
  cloves: "clove",
  leaves: "leaf",
  loaves: "loaf",
  berries: "berry",
  onions: "onion",
  carrots: "carrot",
  ribs: "rib",
  stalks: "stalk",
  eggs: "egg",
  breasts: "breast",
  thighs: "thigh",
  cans: "can"
};

export function singularizeWord(word: string): string {
  const lowerWord = word.toLowerCase();
  if (lowerWord in IRREGULAR_PLURALS) {
    return IRREGULAR_PLURALS[lowerWord];
  }
  if (lowerWord.endsWith("ies") && lowerWord.length > 3) {
    return `${lowerWord.slice(0, -3)}y`;
  }
  if (lowerWord.endsWith("es") && (lowerWord.endsWith("shes") || lowerWord.endsWith("ches") || lowerWord.endsWith("xes"))) {
    return lowerWord.slice(0, -2);
  }
  if (lowerWord.endsWith("s") && !lowerWord.endsWith("ss") && lowerWord.length > 2) {
    return lowerWord.slice(0, -1);
  }
  return lowerWord;
}

const CLEAN_NAME_CACHE: Map<string, string> = new Map();

export function cleanIngredientName(rawName: string): string {
  const cached = CLEAN_NAME_CACHE.get(rawName);
  if (cached !== undefined) {
    return cached;
  }
  // Lowercase, remove punctuation and parentheses
  let cleaned = rawName.toLowerCase().replace(/\([^)]*\)/g, "");
  cleaned = cleaned.replace(/[^\w\s-]/g, " ").replace(/\s+/g, " ").trim();

  // Split into tokens, filter out descriptors, and singularize
  const tokens = cleaned
    .split(/\s+/)
    .filter((token: string): boolean => !DESCRIPTOR_WORDS.has(token))
    .map((token: string): string => singularizeWord(token));

  const result = tokens.join(" ").trim();
  if (CLEAN_NAME_CACHE.size >= 4096) {
    CLEAN_NAME_CACHE.clear();
  }
  CLEAN_NAME_CACHE.set(rawName, result);
  return result;
}

export function extractDescriptorNotes(rawName: string): string[] {
  let cleaned = rawName.toLowerCase().replace(/\([^)]*\)/g, "");
  cleaned = cleaned.replace(/[^\w\s-]/g, " ").replace(/\s+/g, " ").trim();

  const tokens = cleaned.split(/\s+/);
  const foundDescriptors: string[] = [];
  for (const token of tokens) {
    if (DESCRIPTOR_WORDS.has(token)) {
      foundDescriptors.push(token);
    }
  }
  return foundDescriptors;
}

export const GENERIC_ROOT_WORDS: Set<string> = new Set([
  "sausage",
  "flour",
  "sugar",
  "oil",
  "vinegar",
  "cheese",
  "pepper",
  "milk",
  "cream",
  "rice",
  "bean",
  "beans",
  "broth",
  "stock",
  "meat",
  "beef",
  "pork",
  "chicken",
  "turkey",
  "onion",
  "butter",
  "salt",
  "sauce",
  "paste",
  "mustard",
  "chocolate",
  "bread",
  "potato",
  "potatoes",
  "mushroom",
  "mushrooms",
  "wine",
  "pasta",
  "noodle",
  "noodles",
  "syrup",
  "tea",
  "coffee",
  "cereal",
  "yogurt"
]);

export function matchIngredient(
  query: string,
  dictionary: DictionaryIngredient[]
): DictionaryIngredient | null {
  const cleanedQuery = cleanIngredientName(query);
  if (!cleanedQuery) {
    return null;
  }

  // 1. User-defined custom ingredients exact match (top priority)
  for (const item of dictionary) {
    if (!item.user) continue;
    if (cleanIngredientName(item.name) === cleanedQuery) {
      return item;
    }
    for (const alias of item.aliases) {
      if (cleanIngredientName(alias) === cleanedQuery) {
        return item;
      }
    }
  }

  // 2. Built-in direct canonical name match
  for (const item of dictionary) {
    if (item.user) continue;
    if (cleanIngredientName(item.name) === cleanedQuery) {
      return item;
    }
  }

  // 3. Built-in direct alias match
  for (const item of dictionary) {
    if (item.user) continue;
    for (const alias of item.aliases) {
      if (cleanIngredientName(alias) === cleanedQuery) {
        return item;
      }
    }
  }

  // 4. Substring containment match with qualifier safety
  let bestMatch: DictionaryIngredient | null = null;
  let longestMatchedLength = 0;
  const paddedQuery = ` ${cleanedQuery} `;
  const queryTokensArray = cleanedQuery.split(/\s+/);
  const queryTokens = new Set(queryTokensArray);
  const queryLastToken = queryTokensArray[queryTokensArray.length - 1];
  const queryEndsInGenericRoot = GENERIC_ROOT_WORDS.has(queryLastToken);

  for (const item of dictionary) {
    const candidates = [item.name, ...item.aliases];
    for (const rawCandidate of candidates) {
      const candidateClean = cleanIngredientName(rawCandidate);
      if (!candidateClean) continue;

      // Candidate must match on whole word boundaries
      if (!paddedQuery.includes(` ${candidateClean} `)) continue;

      const candidateTokensArray = candidateClean.split(/\s+/);
      const candidateTokens = new Set(candidateTokensArray);
      const candidateLastToken = candidateTokensArray[candidateTokensArray.length - 1];

      // If query ends in a generic root word (e.g. sausage, cheese), candidate must include that root
      if (queryEndsInGenericRoot && !candidateTokens.has(queryLastToken)) {
        continue;
      }

      // Do not collapse distinct varieties into single generic roots or shorter base categories
      if (
        (GENERIC_ROOT_WORDS.has(candidateClean) || GENERIC_ROOT_WORDS.has(candidateLastToken)) &&
        candidateClean !== cleanedQuery
      ) {
        const extraTokens = [...queryTokens].filter((t: string): boolean => !candidateTokens.has(t));
        if (extraTokens.length > 0) {
          continue;
        }
      }

      if (candidateClean.length > longestMatchedLength) {
        bestMatch = item;
        longestMatchedLength = candidateClean.length;
      }
    }
  }

  if (!bestMatch && cleanedQuery.includes(" or ")) {
    const parts = cleanedQuery.split(/\s+or\s+/);
    const primaryPart = parts[0]?.trim();
    const secondaryPart = parts[1]?.trim();

    if (primaryPart) {
      const match1 = matchIngredient(primaryPart, dictionary);
      if (match1) return match1;
    }
    if (secondaryPart) {
      const match2 = matchIngredient(secondaryPart, dictionary);
      if (match2) return match2;
    }
    if (primaryPart && secondaryPart) {
      const secondaryTokens = secondaryPart.split(/\s+/);
      const trailingNoun = secondaryTokens[secondaryTokens.length - 1];
      if (trailingNoun && !primaryPart.includes(trailingNoun)) {
        const reconstructedPrimary = `${primaryPart} ${trailingNoun}`;
        const matchReconstructed = matchIngredient(reconstructedPrimary, dictionary);
        if (matchReconstructed) return matchReconstructed;
      }
    }
  }

  return bestMatch;
}
