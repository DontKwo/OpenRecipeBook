import type { DictionaryIngredient } from "../recipe/types";
import { getConversionConfig } from "./customConversions";
import { DENSITY_TABLE, type DensityRecord } from "./densityData";

export { DENSITY_TABLE, type DensityRecord };

export function getEffectiveDensityTable(): Record<string, DensityRecord> {
  const config = getConversionConfig();
  const disabledSet = new Set(config.disabledDensities);
  const merged: Record<string, DensityRecord> = {};

  for (const [key, record] of Object.entries(DENSITY_TABLE)) {
    if (!disabledSet.has(key)) {
      merged[key] = record;
    }
  }

  for (const [key, custom] of Object.entries(config.densities)) {
    if (custom.disabled || disabledSet.has(key)) {
      delete merged[key];
      continue;
    }
    merged[key] = {
      name: custom.name,
      category: custom.category || "Custom",
      gramsPerMl: custom.gramsPerMl,
      source: custom.source || "User Override",
      aliases: custom.aliases || [],
      isCustom: true
    };
  }

  return merged;
}

export function convertVolumeToGrams(volumeMl: number, gramsPerMl: number): number {
  return Math.round(volumeMl * gramsPerMl);
}

export function convertGramsToVolumeMl(grams: number, gramsPerMl: number): number {
  if (gramsPerMl <= 0) return 0;
  return Math.round(grams / gramsPerMl);
}

export function convertFahrenheitToCelsius(fahrenheit: number): number {
  return Math.round(((fahrenheit - 32) * 5) / 9);
}

export function convertCelsiusToFahrenheit(celsius: number): number {
  return Math.round((celsius * 9) / 5 + 32);
}

export function findIngredientDensity(
  ingredientName?: string,
  extraDictionary?: DictionaryIngredient[]
): { gramsPerMl: number; source: string; matchedName: string } | null {
  if (!ingredientName || !ingredientName.trim()) {
    return null;
  }

  const clean = ingredientName
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\b(chopped|diced|minced|melted|softened|cold|warm|fresh|dried|crushed|sifted|packed|to taste|shredded|grated)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return null;

  // Check user overrides / custom density definitions first
  const config = getConversionConfig();
  for (const [key, custom] of Object.entries(config.densities)) {
    if (custom.disabled) continue;
    const recName = custom.name.toLowerCase();
    const keyName = key.replace(/-/g, " ");
    if (clean === recName || clean === keyName || clean.includes(recName) || recName.includes(clean)) {
      return {
        gramsPerMl: custom.gramsPerMl,
        source: custom.source || "User Override",
        matchedName: custom.name
      };
    }
    for (const alias of custom.aliases || []) {
      const a = alias.toLowerCase();
      if (a && (clean === a || clean.includes(a) || a.includes(clean))) {
        return {
          gramsPerMl: custom.gramsPerMl,
          source: custom.source || "User Override",
          matchedName: custom.name
        };
      }
    }
  }

  // Check custom dictionary entries next
  if (extraDictionary && extraDictionary.length > 0) {
    const dictMatch = extraDictionary.find((item: DictionaryIngredient): boolean => {
      if (!item.gramsPerMl) return false;
      const itemName = item.name.toLowerCase();
      if (clean === itemName || clean.includes(itemName) || itemName.includes(clean)) return true;
      return item.aliases.some((alias: string): boolean => {
        const a = alias.toLowerCase();
        return clean === a || clean.includes(a);
      });
    });

    if (dictMatch && dictMatch.gramsPerMl) {
      return {
        gramsPerMl: dictMatch.gramsPerMl,
        source: dictMatch.densitySource || "Ingredient Dictionary",
        matchedName: dictMatch.name
      };
    }
  }

  // Check effective density table (built-in minus disabled + overrides)
  const effectiveTable = getEffectiveDensityTable();
  for (const [key, record] of Object.entries(effectiveTable)) {
    const recName = record.name.toLowerCase();
    const keyName = key.replace(/-/g, " ");

    if (clean === recName || clean === keyName || clean.includes(keyName) || recName.includes(clean)) {
      return { gramsPerMl: record.gramsPerMl, source: record.source, matchedName: record.name };
    }

    if (record.aliases) {
      for (const alias of record.aliases) {
        const a = alias.toLowerCase();
        if (a && (clean === a || clean.includes(a) || a.includes(clean))) {
          return { gramsPerMl: record.gramsPerMl, source: record.source, matchedName: record.name };
        }
      }
    }
  }

  return null;
}
