import type { ShoppingList, ShoppingItem, DictionaryIngredient } from "../recipe/types";
import { parseIngredient } from "../scaling/parseIngredient";
import { scaleIngredient, scaleQuantity } from "../scaling/scaleIngredient";
import { matchIngredient, cleanIngredientName } from "../ingredients/matcher";
import { BUILT_IN_INGREDIENTS } from "../../data/defaultIngredients";
import { formatFractionalNumber, promoteUnit, pluralizeUnit } from "../scaling/formatQuantity";

export function createDefaultShoppingList(name: string = "Groceries"): ShoppingList {
  return {
    id: `list-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    name,
    items: []
  };
}

function formatShoppingText(amount: number, unit: string | undefined, name: string): string {
  const promoted = promoteUnit(amount, unit);
  const formattedAmount = formatFractionalNumber(promoted.amount);
  const unitPart = promoted.unit ? pluralizeUnit(promoted.unit, promoted.amount) : "";
  return `${formattedAmount} ${unitPart} ${name}`.replace(/\s+/g, " ").trim();
}

export function buildShoppingItemFromIngredient(
  rawText: string,
  recipeTitle?: string,
  multiplier: number = 1,
  dictionary: DictionaryIngredient[] = BUILT_IN_INGREDIENTS
): ShoppingItem {
  const parsed = parseIngredient(rawText);
  const ingredient = parsed.ingredient;

  let scaledQuantity = ingredient.quantity;
  if (scaledQuantity && multiplier !== 1) {
    scaledQuantity = scaleQuantity(scaledQuantity, multiplier);
  }

  const namePart = ingredient.name || rawText;
  const matched = matchIngredient(namePart, dictionary);
  const aisle = matched?.aisle || "Pantry";

  let displayText = rawText;
  if (scaledQuantity && scaledQuantity.kind === "single") {
    displayText = formatShoppingText(scaledQuantity.value, ingredient.unit, namePart);
  } else if (scaledQuantity?.kind === "range" && multiplier !== 1) {
    displayText = scaleIngredient(ingredient, multiplier).formattedText;
  }

  return {
    id: `shop-item-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
    text: displayText,
    quantity: scaledQuantity,
    unit: ingredient.unit,
    name: namePart,
    mergeKey: cleanIngredientName(ingredient.name || ""),
    aisle,
    checked: false,
    recipeId: recipeTitle
  };
}

export function mergeShoppingItems(existingItems: ShoppingItem[], newItems: ShoppingItem[]): ShoppingItem[] {
  const merged: ShoppingItem[] = existingItems.map((item: ShoppingItem): ShoppingItem => ({ ...item }));
  const indexByKey = new Map<string, ShoppingItem>();

  for (const item of merged) {
    if (!item.checked && !item.inPantry && item.mergeKey && item.quantity?.kind === "single") {
      const bucketKey = `${item.mergeKey}\0${item.unit || ""}`;
      if (!indexByKey.has(bucketKey)) {
        indexByKey.set(bucketKey, item);
      }
    }
  }

  for (const newItem of newItems) {
    if (!newItem.mergeKey || !newItem.quantity || newItem.quantity.kind !== "single" || newItem.checked || newItem.inPantry) {
      merged.push({ ...newItem });
      continue;
    }
    const bucketKey = `${newItem.mergeKey}\0${newItem.unit || ""}`;
    const target = indexByKey.get(bucketKey);
    if (!target || !target.quantity || target.quantity.kind !== "single") {
      const pushed: ShoppingItem = { ...newItem };
      merged.push(pushed);
      if (!indexByKey.has(bucketKey)) {
        indexByKey.set(bucketKey, pushed);
      }
      continue;
    }
    const combinedValue = target.quantity.value + newItem.quantity.value;
    target.quantity = { kind: "single", value: combinedValue };
    target.text = formatShoppingText(combinedValue, target.unit, target.name || "");
  }

  return merged;
}

export const DEFAULT_AISLE_ORDER: string[] = [
  "Produce",
  "Bakery",
  "Meat & Seafood",
  "Dairy",
  "Deli",
  "Pantry",
  "Baking",
  "Spices & Seasonings",
  "Frozen",
  "Beverages",
  "Household & Other",
  "Other"
];

export function getOrderedAisles(list?: ShoppingList): string[] {
  const baseOrder = list?.aisleOrder && list.aisleOrder.length > 0
    ? [...list.aisleOrder]
    : [...DEFAULT_AISLE_ORDER];

  // Include any custom aisles
  if (list?.customAisles) {
    for (const custom of list.customAisles) {
      if (!baseOrder.includes(custom)) {
        baseOrder.push(custom);
      }
    }
  }

  // Include any aisles currently present on items
  if (list?.items) {
    for (const item of list.items) {
      const aisle = item.aisle || "Other";
      if (!baseOrder.includes(aisle)) {
        baseOrder.push(aisle);
      }
    }
  }

  return baseOrder;
}

export function sortAisleGroups(
  groups: Record<string, ShoppingItem[]>,
  aisleOrder: string[]
): Array<{ aisle: string; items: ShoppingItem[] }> {
  const sorted: Array<{ aisle: string; items: ShoppingItem[] }> = [];

  for (const aisle of aisleOrder) {
    if (groups[aisle] && groups[aisle].length > 0) {
      sorted.push({ aisle, items: groups[aisle] });
    }
  }

  // Append any aisles in groups not in order list
  for (const [aisle, items] of Object.entries(groups)) {
    if (!sorted.some((entry) => entry.aisle === aisle) && items.length > 0) {
      sorted.push({ aisle, items });
    }
  }

  return sorted;
}

export function reorderAisles(order: string[], fromIndex: number, toIndex: number): string[] {
  if (fromIndex < 0 || fromIndex >= order.length || toIndex < 0 || toIndex >= order.length) {
    return order;
  }
  const result = [...order];
  const [removed] = result.splice(fromIndex, 1);
  result.splice(toIndex, 0, removed);
  return result;
}

export function formatShoppingListAsText(list: ShoppingList): string {
  const groupedByAisle: Record<string, ShoppingItem[]> = {};
  for (const item of list.items) {
    const aisle = item.aisle || "Other";
    if (!groupedByAisle[aisle]) {
      groupedByAisle[aisle] = [];
    }
    groupedByAisle[aisle].push(item);
  }

  const order = getOrderedAisles(list);
  const sortedEntries = sortAisleGroups(groupedByAisle, order);

  const lines: string[] = [`${list.name}:`, ""];
  for (const { aisle, items } of sortedEntries) {
    lines.push(`[${aisle}]`);
    for (const item of items) {
      const checkMark = item.checked ? "[x]" : "[ ]";
      const source = item.recipeId ? ` (${item.recipeId})` : "";
      lines.push(`${checkMark} ${item.text}${source}`);
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}
