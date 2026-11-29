import { describe, it, expect } from "vitest";
import type { Recipe } from "../src/domain/recipe/types";
import type { BackupArchiveData } from "../src/domain/export/ownFormat";
import {
  computeBackupDiff,
  createDefaultRestoreDecisions,
  diffRecipeFields,
  planBackupRestoreExecution
} from "../src/domain/backup/backupDiff";

function buildRecipe(overrides: Partial<Recipe>): Recipe {
  return {
    id: overrides.id || "rec-default",
    title: overrides.title || "Sample Recipe",
    description: overrides.description ?? "Tasty homemade dish",
    servings: overrides.servings ?? 4,
    prepMinutes: overrides.prepMinutes ?? 10,
    cookMinutes: overrides.cookMinutes ?? 20,
    ingredientGroups: overrides.ingredientGroups ?? [
      { items: [{ id: "ing-1", raw: "1 cup flour", scalable: true }] }
    ],
    directionGroups: overrides.directionGroups ?? [
      { steps: [{ id: "step-1", text: "Mix and bake." }] }
    ],
    notes: overrides.notes ?? "Serve warm",
    cookLog: [],
    courses: overrides.courses ?? ["Dinner"],
    categories: overrides.categories ?? [],
    collectionIds: overrides.collectionIds ?? [],
    tags: overrides.tags ?? ["easy"],
    rating: overrides.rating ?? 5,
    favorite: overrides.favorite ?? false,
    photoIds: overrides.photoIds ?? [],
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: overrides.updatedAt || "2026-11-01T00:00:00.000Z",
    schemaVersion: 1
  };
}

function buildArchive(recipes: Recipe[]): BackupArchiveData {
  return {
    manifest: {
      format: "openrecipebook-library",
      version: 1,
      exportedAt: "2026-11-28T00:00:00.000Z",
      appVersion: "0.1.3",
      counts: { recipes: recipes.length, photos: 0 }
    },
    recipes,
    photos: [],
    collections: [],
    mealPlan: [],
    shoppingLists: [],
    combos: [],
    userIngredients: []
  };
}

describe("Git-Diff Backup Restore Planner", (): void => {
  it("categorizes added, modified, unchanged, and local-only recipes while ignoring updatedAt noise", (): void => {
    const unchangedLocal = buildRecipe({ id: "rec-same", title: "Tomato Soup", updatedAt: "2026-11-05T00:00:00.000Z" });
    const modifiedLocal = buildRecipe({
      id: "rec-mod",
      title: "Pancakes",
      servings: 2,
      ingredientGroups: [{ items: [{ id: "i1", raw: "1 cup flour", scalable: true }] }]
    });
    const localOnly = buildRecipe({ id: "rec-local", title: "Local Guacamole" });

    const unchangedBackup = buildRecipe({ id: "rec-same", title: "Tomato Soup", updatedAt: "2026-11-20T00:00:00.000Z" });
    const modifiedBackup = buildRecipe({
      id: "rec-mod",
      title: "Pancakes",
      servings: 6,
      ingredientGroups: [{ items: [{ id: "i1", raw: "2 cups buttermilk", scalable: true }] }]
    });
    const addedBackup = buildRecipe({ id: "rec-new", title: "Apple Crumble" });

    const diff = computeBackupDiff(
      [unchangedLocal, modifiedLocal, localOnly],
      buildArchive([unchangedBackup, modifiedBackup, addedBackup])
    );

    expect(diff.unchanged).toHaveLength(1);
    expect(diff.unchanged[0].title).toBe("Tomato Soup");
    expect(diff.added).toHaveLength(1);
    expect(diff.added[0].title).toBe("Apple Crumble");
    expect(diff.onlyLocal).toHaveLength(1);
    expect(diff.onlyLocal[0].title).toBe("Local Guacamole");
    expect(diff.modified).toHaveLength(1);
    expect(diff.modified[0].diffs.map((d): string => d.field)).toEqual(
      expect.arrayContaining(["servings", "ingredients"])
    );
  });

  it("defaults to adding new recipes, skipping overwrites, and keeping all local-only recipes", (): void => {
    const modLocal = buildRecipe({ id: "rec-mod", title: "Chili", notes: "Mild" });
    const modBackup = buildRecipe({ id: "rec-mod", title: "Chili", notes: "Spicy" });
    const addedBackup = buildRecipe({ id: "rec-new", title: "Cornbread" });
    const localOnly = buildRecipe({ id: "rec-local", title: "House Salad" });

    const diff = computeBackupDiff([modLocal, localOnly], buildArchive([modBackup, addedBackup]));
    const defaults = createDefaultRestoreDecisions(diff);
    const plan = planBackupRestoreExecution(diff, defaults);

    expect(plan.toAdd.map((r): string => r.id)).toEqual(["rec-new"]);
    expect(plan.toOverwrite).toHaveLength(0);
    expect(plan.toSkipCount).toBe(1);
    expect(plan.toDelete).toHaveLength(0);
  });

  it("executes overwrites and local deletions only when explicitly permitted", (): void => {
    const modLocal = buildRecipe({ id: "rec-1", title: "Waffles", servings: 2 });
    const modBackup = buildRecipe({ id: "backup-different-id", title: "Waffles", servings: 8 });
    const localOnly = buildRecipe({ id: "rec-local", title: "Toast" });

    const diff = computeBackupDiff([modLocal, localOnly], buildArchive([modBackup]));
    const decisions = createDefaultRestoreDecisions(diff);
    decisions.overwriteKeys.add(diff.modified[0].key);
    decisions.deleteLocalKeys.add(diff.onlyLocal[0].key);

    const plan = planBackupRestoreExecution(diff, decisions);
    expect(plan.toOverwrite).toHaveLength(1);
    // Preserves matched local ID on overwrite so duplicate copies are never created.
    expect(plan.toOverwrite[0].replacement.id).toBe("rec-1");
    expect(plan.toOverwrite[0].replacement.servings).toBe(8);
    expect(plan.toDelete.map((r): string => r.id)).toEqual(["rec-local"]);
  });

  it("computes added and removed ingredient lines accurately", (): void => {
    const a = buildRecipe({
      id: "r1",
      ingredientGroups: [{ items: [{ id: "1", raw: "1 cup oats", scalable: true }, { id: "2", raw: "1 egg", scalable: true }] }]
    });
    const b = buildRecipe({
      id: "r1",
      ingredientGroups: [{ items: [{ id: "1", raw: "1 cup oats", scalable: true }, { id: "3", raw: "2 tbsp honey", scalable: true }] }]
    });
    const diffs = diffRecipeFields(a, b);
    expect(diffs).toHaveLength(1);
    expect(diffs[0].removedLines).toEqual(["1 egg"]);
    expect(diffs[0].addedLines).toEqual(["2 tbsp honey"]);
  });
});
