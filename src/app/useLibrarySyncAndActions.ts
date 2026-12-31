import { db } from "../data/db";
import type {
  Collection,
  Combo,
  DictionaryIngredient,
  MealPlanEntry,
  Recipe,
  SavedMenu,
  ShoppingList
} from "../domain/recipe/types";
import { SAMPLE_RECIPES, DEFAULT_COLLECTIONS } from "../data/sampleRecipes";
import { runRecipeCleanupMigration } from "../data/migration";
import { saveRecipe } from "../data/recipePersistence";
import { hydratePhotoUrlCache, saveImportedPhotosToDb } from "../domain/recipe/photoPipeline";
import { createDefaultShoppingList } from "../domain/shopping/shoppingService";
import {
  syncLibraryWithStorage,
  writeRecipeToStorage,
  deleteRecipeFromStorage,
  isBrowserDemoMode,
  detectPlatform
} from "../domain/storage/recipeStorageService";
import { importBackupZip, importRecipeFromJson, type BackupArchiveData } from "../domain/export/ownFormat";
import { parseRecipeKeeperZip } from "../domain/import/recipeKeeper";
import { parsePaprikaRecipesZip } from "../domain/import/paprika";
import { parseSchemaRecipeJsonLd } from "../domain/import/jsonld";
import { parseMealieRecipesZip, parseTandoorRecipesJson } from "../domain/import/serverExports";
import { parsePlainTextRecipe } from "../domain/import/textRecipeParser";
import { mergeUserIngredients } from "../domain/ingredients/ingredientInterop";
import type { BackupRestoreExecutionPlan } from "../domain/backup/backupDiff";

export interface SyncedLibraryState {
  active: Recipe[];
  trashed: Recipe[];
  shoppingLists: ShoppingList[];
  mealPlanEntries: MealPlanEntry[];
  combos: Combo[];
  userIngredients: DictionaryIngredient[];
  collections: Collection[];
  savedMenus: SavedMenu[];
  promptFirstRunSamples: boolean;
}

export async function loadAndSyncLibraryState(): Promise<SyncedLibraryState> {
  const hasSeededBeforeMigration = await db.settings.get("has_seeded_initial_recipes");
  await runRecipeCleanupMigration(isBrowserDemoMode() || Boolean(hasSeededBeforeMigration));
  await hydratePhotoUrlCache();

  let allStored = await db.recipes.toArray();
  const syncResult = await syncLibraryWithStorage(allStored);

  const hasPendingTransfer = Boolean(
    syncResult.storageInfo.previousStoragePath &&
      syncResult.storageInfo.previousStoragePath !== syncResult.storageInfo.storagePath
  );

  if (hasPendingTransfer) {
    const activeDiskIds = new Set<string>();
    for (const file of syncResult.storageInfo.files) {
      if (file.kind === "recipe" && file.recipeId) activeDiskIds.add(file.recipeId);
    }
    for (const storedRecipe of allStored) {
      if (!activeDiskIds.has(storedRecipe.id)) await db.recipes.delete(storedRecipe.id);
    }
    for (const imported of syncResult.importedRecipes) await db.recipes.put(imported);
    allStored = await db.recipes.toArray();
  } else if (syncResult.importedRecipes.length > 0) {
    for (const imported of syncResult.importedRecipes) await db.recipes.put(imported);
    allStored = await db.recipes.toArray();
  }

  if (syncResult.restoredMetadata) {
    const meta = syncResult.restoredMetadata;
    if ((await db.collections.count()) === 0 && meta.collections.length > 0) {
      for (const col of meta.collections) await db.collections.put(col);
    }
    if ((await db.mealPlan.count()) === 0 && meta.mealPlan.length > 0) {
      for (const entry of meta.mealPlan) await db.mealPlan.put(entry);
    }
    if ((await db.shoppingLists.count()) === 0 && meta.shoppingLists.length > 0) {
      for (const list of meta.shoppingLists) await db.shoppingLists.put(list);
    }
    if ((await db.combos.count()) === 0 && meta.combos.length > 0) {
      for (const combo of meta.combos) await db.combos.put(combo);
    }
    if ((await db.userIngredients.count()) === 0 && meta.userIngredients.length > 0) {
      for (const ing of meta.userIngredients) await db.userIngredients.put(ing);
    }
  }

  let promptFirstRunSamples = false;
  const hasSeededInitial = await db.settings.get("has_seeded_initial_recipes");
  if (allStored.length === 0 && !hasSeededInitial && !hasPendingTransfer) {
    if (isBrowserDemoMode() || detectPlatform() === "android") {
      for (const sample of SAMPLE_RECIPES) {
        await db.recipes.put(sample);
        await writeRecipeToStorage(sample);
      }
      await db.settings.put({ key: "has_seeded_initial_recipes", value: true });
      allStored = await db.recipes.toArray();
    } else {
      promptFirstRunSamples = true;
    }
  } else if (!hasSeededInitial && allStored.length > 0) {
    await db.settings.put({ key: "has_seeded_initial_recipes", value: true });
  } else {
    const sampleMap = new Map(SAMPLE_RECIPES.map((sampleItem: Recipe): [string, Recipe] => [sampleItem.id, sampleItem]));
    for (const recipe of allStored) {
      const sample = sampleMap.get(recipe.id);
      if (!sample) continue;
      let updated = false;
      if (!recipe.photoIds || recipe.photoIds.length === 0) {
        recipe.photoIds = sample.photoIds;
        updated = true;
      }
      if (sample.courses && sample.courses.length > 0) {
        const currentCourses = new Set(recipe.courses || []);
        const missing = sample.courses.filter((courseName: string): boolean => !currentCourses.has(courseName));
        if (missing.length > 0) {
          recipe.courses = [...(recipe.courses || []), ...missing];
          updated = true;
        }
      }
      if (updated) await db.recipes.put(recipe);
    }
  }

  const active: Recipe[] = [];
  const trashed: Recipe[] = [];
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  for (const recipe of allStored) {
    if (recipe.deletedAt) {
      if (now - new Date(recipe.deletedAt).getTime() > thirtyDaysMs) {
        await db.recipes.delete(recipe.id);
        await deleteRecipeFromStorage(recipe.id, recipe.title);
      } else {
        trashed.push(recipe);
      }
    } else {
      active.push(recipe);
    }
  }

  const hasSeededShopping = await db.settings.get("has_seeded_default_shopping_list");
  let shoppingLists = await db.shoppingLists.toArray();
  if (shoppingLists.length === 0 && !hasSeededShopping) {
    const defaultList = createDefaultShoppingList("Groceries");
    await db.shoppingLists.add(defaultList);
    await db.settings.put({ key: "has_seeded_default_shopping_list", value: true });
    shoppingLists = [defaultList];
  } else if (!hasSeededShopping && shoppingLists.length > 0) {
    await db.settings.put({ key: "has_seeded_default_shopping_list", value: true });
  }

  const [mealPlanEntries, combos, userIngredients, existingCollections, menuSetting] = await Promise.all([
    db.mealPlan.toArray(),
    db.combos.toArray(),
    db.userIngredients.toArray(),
    db.collections.toArray(),
    db.settings.get("savedMenus")
  ]);

  let collections = existingCollections;
  if (collections.length === 0) {
    for (const col of DEFAULT_COLLECTIONS) await db.collections.put(col);
    collections = await db.collections.toArray();
  }

  const savedMenus = menuSetting && Array.isArray(menuSetting.value) ? (menuSetting.value as SavedMenu[]) : [];
  return {
    active,
    trashed,
    shoppingLists,
    mealPlanEntries,
    combos,
    userIngredients,
    collections,
    savedMenus,
    promptFirstRunSamples
  };
}

export interface ParsedImportFileOutcome {
  candidates?: Recipe[];
  directRecipe?: Recipe;
  message?: string;
}

export async function parseImportedFileUpload(file: File): Promise<ParsedImportFileOutcome> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".json") || lower.endsWith(".jsonld")) {
    const text = await file.text();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed && typeof parsed === "object" && ("@context" in parsed || "@graph" in parsed)) {
      const imported = parseSchemaRecipeJsonLd(parsed);
      return imported.length > 0 ? { candidates: imported } : { message: "No recipe entries found in JSON-LD file." };
    }
    const serverRecipes = parseTandoorRecipesJson(parsed);
    if (serverRecipes.length > 0) return { candidates: serverRecipes };
    const parsedRecipe = importRecipeFromJson(text);
    await saveRecipe(parsedRecipe.recipe);
    await writeRecipeToStorage(parsedRecipe.recipe);
    return { directRecipe: parsedRecipe.recipe };
  }

  if (lower.endsWith(".zip") || lower.endsWith(".paprikarecipes")) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (lower.endsWith(".paprikarecipes")) {
      const list = parsePaprikaRecipesZip(bytes);
      return list.length > 0 ? { candidates: list } : { message: "No recipes found in .paprikarecipes archive." };
    }
    try {
      const rkResult = parseRecipeKeeperZip(bytes);
      await saveImportedPhotosToDb(rkResult.photos);
      return { candidates: rkResult.recipes };
    } catch {
      const mealieRecipes = parseMealieRecipesZip(bytes);
      if (mealieRecipes.length > 0) return { candidates: mealieRecipes };
      const backupData = importBackupZip(bytes);
      await saveImportedPhotosToDb(backupData.photos || []);
      return { candidates: backupData.recipes };
    }
  }

  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    const parsed = parsePlainTextRecipe(await file.text());
    const nowIso = new Date().toISOString();
    return {
      candidates: [
        {
          id: `text-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: parsed.title,
          description: parsed.description,
          sourceUrl: parsed.sourceUrl,
          servings: parsed.servings || 4,
          prepMinutes: parsed.prepMinutes,
          cookMinutes: parsed.cookMinutes,
          totalMinutes: parsed.totalMinutes,
          ingredientGroups: parsed.ingredientGroups.map((g) => ({
            heading: g.heading,
            items: g.items.map((raw, idx) => ({ id: `ing-${idx + 1}`, raw, scalable: true }))
          })),
          directionGroups: parsed.directionGroups.map((g) => ({
            heading: g.heading,
            steps: g.steps.map((stepText, idx) => ({ id: `step-${idx + 1}`, text: stepText }))
          })),
          notes: parsed.notes,
          cookLog: [],
          courses: ["Dinner"],
          categories: [],
          collectionIds: [],
          tags: [],
          rating: 0,
          favorite: false,
          photoIds: [],
          createdAt: nowIso,
          updatedAt: nowIso,
          schemaVersion: 1
        }
      ]
    };
  }

  return {
    message: "Unsupported file format. Choose a recipe-server zip, .paprikarecipes, .recipe.json, .json, .txt, or .md."
  };
}

export async function executeBackupRestorePlan(
  plan: BackupRestoreExecutionPlan,
  backupData: BackupArchiveData
): Promise<string[]> {
  if (plan.mergeMetadata) {
    await saveImportedPhotosToDb(backupData.photos || []);
    for (const col of backupData.collections || []) await db.collections.put(col);
    for (const meal of backupData.mealPlan || []) await db.mealPlan.put(meal);
    for (const list of backupData.shoppingLists || []) await db.shoppingLists.put(list);
    for (const combo of backupData.combos || []) await db.combos.put(combo);
    const existingIngs = await db.userIngredients.toArray();
    for (const ing of mergeUserIngredients(existingIngs, backupData.userIngredients || []).merged) {
      await db.userIngredients.put(ing);
    }
  }
  for (const rec of plan.toAdd) {
    const saved = await saveRecipe(rec);
    await writeRecipeToStorage(saved);
  }
  for (const item of plan.toOverwrite) {
    await db.recipeVersions.put({
      id: `ver-restore-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipeId: item.existing.id,
      timestamp: new Date().toISOString(),
      summary: "Pre-restore backup snapshot",
      snapshot: item.existing
    });
    const saved = await saveRecipe(item.replacement);
    await writeRecipeToStorage(saved);
  }
  for (const rec of plan.toDelete) {
    await db.recipes.delete(rec.id);
    await deleteRecipeFromStorage(rec.id, rec.title);
  }
  const parts = [`+${plan.toAdd.length} added`, `~${plan.toOverwrite.length} updated`, `=${plan.toSkipCount} skipped`];
  if (plan.toDelete.length > 0) parts.push(`-${plan.toDelete.length} deleted`);
  return parts;
}
