import { useState, useEffect, useCallback, type Dispatch, type SetStateAction } from "react";
import { db } from "../data/db";
import type {
  Recipe,
  ShoppingList,
  ShoppingItem,
  MealPlanEntry,
  Combo,
  DictionaryIngredient,
  Collection,
  SavedMenu
} from "../domain/recipe/types";
import { SAMPLE_RECIPES } from "../data/sampleRecipes";
import { exportRecipesBatchZip, type BackupArchiveData } from "../domain/export/ownFormat";
import { saveImportedPhotosToDb } from "../domain/recipe/photoPipeline";
import { createDefaultShoppingList, buildShoppingItemFromIngredient, mergeShoppingItems } from "../domain/shopping/shoppingService";
import { saveRecipe } from "../data/recipePersistence";
import { saveFileWithPrompt } from "../domain/export/fileSaveService";
import {
  writeRecipeToStorage,
  deleteRecipeFromStorage,
  writeLibraryMetadataToStorage,
  type AddStorageFilesResult
} from "../domain/storage/recipeStorageService";
import { getSavedLocale, setSavedLocale, type SupportedLocale } from "../i18n/strings";
import { useToast } from "../ui/Toast";
import { usePulseConfirm } from "../ui/usePulseConfirm";
import { loadAndSyncLibraryState, parseImportedFileUpload } from "./useLibrarySyncAndActions";

export type ActiveTab =
  | "library"
  | "recipe-view"
  | "editor"
  | "totals"
  | "planner"
  | "shopping"
  | "settings"
  | "gallery";

export interface AppControllerState {
  showToast: ReturnType<typeof useToast>["showToast"];
  savingPulse: boolean;
  recipes: Recipe[];
  trashedRecipes: Recipe[];
  shoppingLists: ShoppingList[];
  mealPlanEntries: MealPlanEntry[];
  combos: Combo[];
  savedMenus: SavedMenu[];
  setSavedMenus: Dispatch<SetStateAction<SavedMenu[]>>;
  userIngredients: DictionaryIngredient[];
  collections: Collection[];
  activeCollectionId: string | null;
  setActiveCollectionId: Dispatch<SetStateAction<string | null>>;
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale) => void;
  showFirstRunSamplesModal: boolean;
  setShowFirstRunSamplesModal: Dispatch<SetStateAction<boolean>>;
  showUserIngredientsModal: boolean;
  setShowUserIngredientsModal: Dispatch<SetStateAction<boolean>>;
  showCookbookModal: boolean;
  setShowCookbookModal: Dispatch<SetStateAction<boolean>>;
  cookbookInitialCollectionId: string | undefined;
  setCookbookInitialCollectionId: Dispatch<SetStateAction<string | undefined>>;
  cookbookInitialRecipeId: string | undefined;
  setCookbookInitialRecipeId: Dispatch<SetStateAction<string | undefined>>;
  showStorageModal: boolean;
  setShowStorageModal: Dispatch<SetStateAction<boolean>>;
  showShortcutsModal: boolean;
  setShowShortcutsModal: Dispatch<SetStateAction<boolean>>;
  emptyTrashConfirmOpen: boolean;
  setEmptyTrashConfirmOpen: Dispatch<SetStateAction<boolean>>;
  isDraggingOver: boolean;
  activeTab: ActiveTab;
  setActiveTab: Dispatch<SetStateAction<ActiveTab>>;
  selectedRecipeId: string | null;
  setSelectedRecipeId: Dispatch<SetStateAction<string | null>>;
  editingRecipe: Recipe | undefined;
  setEditingRecipe: Dispatch<SetStateAction<Recipe | undefined>>;
  sharedImportUrl: string | undefined;
  setSharedImportUrl: Dispatch<SetStateAction<string | undefined>>;
  cookModeRecipe: Recipe | null;
  setCookModeRecipe: Dispatch<SetStateAction<Recipe | null>>;
  cookModeMultiplier: number;
  setCookModeMultiplier: Dispatch<SetStateAction<number>>;
  importCandidates: Recipe[] | null;
  setImportCandidates: Dispatch<SetStateAction<Recipe[] | null>>;
  pendingBackupRestore: { backupData: BackupArchiveData; archiveFilename: string } | null;
  setPendingBackupRestore: Dispatch<SetStateAction<{ backupData: BackupArchiveData; archiveFilename: string } | null>>;
  persistMetadataToStorage: () => Promise<void>;
  refreshAllData: () => Promise<void>;
  processImportFile: (file: File) => Promise<void>;
  handleSelectRecipe: (id: string) => void;
  handleNewRecipe: () => void;
  handleEditRecipe: (recipe: Recipe) => void;
  handlePersistRecipe: (recipe: Recipe) => Promise<void>;
  handleSaveRecipe: (savedRecipe: Recipe) => Promise<void>;
  handleDuplicateRecipe: (newRecipe: Recipe) => Promise<void>;
  handleDeleteRecipe: (id: string) => Promise<void>;
  handleRemoveSampleRecipes: (sampleIds: string[]) => Promise<void>;
  handleRestoreRecipe: (id: string) => Promise<void>;
  handlePermanentDeleteRecipe: (id: string) => Promise<void>;
  handleEmptyTrash: () => void;
  handleConfirmEmptyTrash: () => Promise<void>;
  handleToggleFavorite: (id: string) => Promise<void>;
  handleBatchDelete: (recipeIds: string[]) => Promise<void>;
  handleBatchTag: (recipeIds: string[], tag: string) => Promise<void>;
  handleBatchExport: (recipeIds: string[]) => Promise<void>;
  handleSaveCollection: (collection: Collection) => Promise<void>;
  handleDeleteCollection: (collectionId: string) => Promise<void>;
  handleBatchAssignCollection: (recipeIds: string[], collectionId: string) => Promise<void>;
  handleSetCollectionRecipes: (collectionId: string, selectedRecipeIds: string[]) => Promise<void>;
  handleStorageFilesImported: (result: AddStorageFilesResult) => Promise<void>;
  handleAddRecipeToShoppingList: (recipe: Recipe, multiplier: number) => Promise<void>;
  handleAddMealsToShoppingList: (entries: MealPlanEntry[]) => Promise<void>;
  handleAddTotalsToShoppingList: (totals: { text: string; aisle: string; quantity?: number; unit?: string }[]) => Promise<void>;
  handleConfirmImport: (selected: Recipe[], duplicateAction: "skip" | "replace" | "keepBoth") => Promise<void>;
}

export function useAppController(): AppControllerState {
  const { showToast } = useToast();
  const { pulsing: savingPulse, triggerPulse: triggerSavePulse } = usePulseConfirm();
  const [recipes, setRecipes] = useState<Recipe[]>(SAMPLE_RECIPES);
  const [trashedRecipes, setTrashedRecipes] = useState<Recipe[]>([]);
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>([]);
  const [mealPlanEntries, setMealPlanEntries] = useState<MealPlanEntry[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [savedMenus, setSavedMenus] = useState<SavedMenu[]>([]);
  const [userIngredients, setUserIngredients] = useState<DictionaryIngredient[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [locale, setLocale] = useState<SupportedLocale>(() => getSavedLocale());
  const [showFirstRunSamplesModal, setShowFirstRunSamplesModal] = useState<boolean>(false);
  const [showUserIngredientsModal, setShowUserIngredientsModal] = useState<boolean>(false);
  const [showCookbookModal, setShowCookbookModal] = useState<boolean>(false);
  const [cookbookInitialCollectionId, setCookbookInitialCollectionId] = useState<string | undefined>(undefined);
  const [cookbookInitialRecipeId, setCookbookInitialRecipeId] = useState<string | undefined>(undefined);
  const [showStorageModal, setShowStorageModal] = useState<boolean>(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [emptyTrashConfirmOpen, setEmptyTrashConfirmOpen] = useState<boolean>(false);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("library");
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | undefined>(undefined);
  const [sharedImportUrl, setSharedImportUrl] = useState<string | undefined>(undefined);
  const [cookModeRecipe, setCookModeRecipe] = useState<Recipe | null>(null);
  const [cookModeMultiplier, setCookModeMultiplier] = useState<number>(1);
  const [importCandidates, setImportCandidates] = useState<Recipe[] | null>(null);
  const [pendingBackupRestore, setPendingBackupRestore] = useState<{
    backupData: BackupArchiveData;
    archiveFilename: string;
  } | null>(null);

  const persistMetadataToStorage = useCallback(async (): Promise<void> => {
    const [storedCols, storedMeals, storedLists, storedCombos, storedIngs] = await Promise.all([
      db.collections.toArray(),
      db.mealPlan.toArray(),
      db.shoppingLists.toArray(),
      db.combos.toArray(),
      db.userIngredients.toArray()
    ]);
    await writeLibraryMetadataToStorage({
      collections: storedCols,
      mealPlan: storedMeals,
      shoppingLists: storedLists,
      combos: storedCombos,
      userIngredients: storedIngs
    });
  }, []);

  const refreshAllData = useCallback(async (): Promise<void> => {
    try {
      const synced = await loadAndSyncLibraryState();
      setRecipes(synced.active);
      setTrashedRecipes(synced.trashed);
      setShoppingLists(synced.shoppingLists);
      setMealPlanEntries(synced.mealPlanEntries);
      setCombos(synced.combos);
      setUserIngredients(synced.userIngredients);
      setCollections(synced.collections);
      setSavedMenus(synced.savedMenus);
      if (synced.promptFirstRunSamples) {
        setShowFirstRunSamplesModal(true);
      }
    } catch {
      // Continue safely on database load error
    }
  }, []);

  const processImportFile = useCallback(
    async (file: File): Promise<void> => {
      try {
        const outcome = await parseImportedFileUpload(file);
        if (outcome.directRecipe) {
          await refreshAllData();
          setSelectedRecipeId(outcome.directRecipe.id);
          setActiveTab("recipe-view");
          showToast(`Imported "${outcome.directRecipe.title}"`);
        } else if (outcome.candidates) {
          setImportCandidates(outcome.candidates);
        } else if (outcome.message) {
          showToast(outcome.message);
        }
      } catch (err: unknown) {
        showToast("Failed to read file: " + (err instanceof Error ? err.message : String(err)));
      }
    },
    [refreshAllData, showToast]
  );

  useEffect(() => {
    const consumeShareHash = (): void => {
      const hash = window.location.hash || "";
      if (hash.startsWith("#import-url=")) {
        const decoded = decodeURIComponent(hash.slice("#import-url=".length));
        if (decoded) {
          setEditingRecipe(undefined);
          setSharedImportUrl(decoded);
          setActiveTab("editor");
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
      }
    };
    consumeShareHash();
    window.addEventListener("hashchange", consumeShareHash);
    return (): void => window.removeEventListener("hashchange", consumeShareHash);
  }, []);

  useEffect(() => {
    void refreshAllData();
    const handleDragOver = (e: DragEvent): void => {
      const types = e.dataTransfer?.types ? Array.from(e.dataTransfer.types) : [];
      if (!types.includes("Files") || types.includes("application/x-openrecipebook-meal")) return;
      e.preventDefault();
      setIsDraggingOver(true);
    };
    const handleDragLeave = (e: DragEvent): void => {
      if (e.relatedTarget === null) setIsDraggingOver(false);
    };
    const handleDrop = async (e: DragEvent): Promise<void> => {
      const types = e.dataTransfer?.types ? Array.from(e.dataTransfer.types) : [];
      if (!types.includes("Files") || types.includes("application/x-openrecipebook-meal")) {
        setIsDraggingOver(false);
        return;
      }
      e.preventDefault();
      setIsDraggingOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) await processImportFile(file);
    };
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);
    return (): void => {
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
    };
  }, [refreshAllData, processImportFile]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || cookModeRecipe ||
        document.querySelector('[aria-modal="true"], [role="menu"]')) return;
      const isInput = Boolean(document.activeElement?.closest('input, textarea, select, [contenteditable="true"]'));
      if (!isInput && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        setEditingRecipe(undefined);
        setActiveTab("editor");
      } else if (!isInput && e.key === "?") {
        e.preventDefault();
        setShowShortcutsModal((prev: boolean): boolean => !prev);
      } else if (e.key === "Escape") {
        if (showShortcutsModal) setShowShortcutsModal(false);
        else if (activeTab === "recipe-view") setActiveTab("library");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return (): void => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, cookModeRecipe, showShortcutsModal]);

  const handlePersistRecipe = async (recipe: Recipe): Promise<void> => {
    const saved = await saveRecipe(recipe);
    await writeRecipeToStorage(saved);
    setRecipes((prev: Recipe[]): Recipe[] => prev.map((r: Recipe): Recipe => (r.id === saved.id ? saved : r)));
  };

  const handleSaveRecipe = async (savedRecipe: Recipe): Promise<void> => {
    const saved = await saveRecipe(savedRecipe);
    await writeRecipeToStorage(saved);
    triggerSavePulse();
    setRecipes((prev: Recipe[]): Recipe[] =>
      prev.some((r: Recipe): boolean => r.id === saved.id)
        ? prev.map((r: Recipe): Recipe => (r.id === saved.id ? saved : r))
        : [...prev, saved]
    );
    setSelectedRecipeId(saved.id);
    setActiveTab("recipe-view");
  };

  const handleDuplicateRecipe = async (newRecipe: Recipe): Promise<void> => {
    const saved = await saveRecipe(newRecipe);
    await writeRecipeToStorage(saved);
    setRecipes((prev: Recipe[]): Recipe[] => [...prev, saved]);
    setSelectedRecipeId(saved.id);
    setActiveTab("recipe-view");
  };

  const handleRestoreRecipe = async (id: string): Promise<void> => {
    const target = trashedRecipes.find((r: Recipe): boolean => r.id === id) || (await db.recipes.get(id));
    if (!target) return;
    const restored: Recipe = { ...target, deletedAt: undefined, updatedAt: new Date().toISOString() };
    await db.recipes.put(restored);
    await writeRecipeToStorage(restored);
    setTrashedRecipes((prev: Recipe[]): Recipe[] => prev.filter((r: Recipe): boolean => r.id !== id));
    setRecipes((prev: Recipe[]): Recipe[] =>
      prev.some((r: Recipe): boolean => r.id === id) ? prev : [...prev, restored]
    );
    showToast(`Restored "${target.title}"`);
  };

  const handleDeleteRecipe = async (id: string): Promise<void> => {
    const target = recipes.find((r: Recipe): boolean => r.id === id);
    if (!target) return;
    const trashedItem: Recipe = { ...target, deletedAt: new Date().toISOString() };
    await db.recipes.put(trashedItem);
    await deleteRecipeFromStorage(target.id, target.title);
    setRecipes((prev: Recipe[]): Recipe[] => prev.filter((r: Recipe): boolean => r.id !== id));
    setTrashedRecipes((prev: Recipe[]): Recipe[] => [...prev, trashedItem]);
    setActiveTab("library");
    showToast({
      message: `Moved "${target.title}" to trash`,
      undo: (): void => {
        void handleRestoreRecipe(id);
      }
    });
  };

  const handleRemoveSampleRecipes = async (sampleIds: string[]): Promise<void> => {
    const idSet = new Set<string>(sampleIds);
    const targets = recipes.filter((r: Recipe): boolean => idSet.has(r.id));
    if (targets.length === 0) return;
    const deletedAt = new Date().toISOString();
    const trashed: Recipe[] = [];
    for (const target of targets) {
      const trashedItem: Recipe = { ...target, deletedAt };
      await db.recipes.put(trashedItem);
      await deleteRecipeFromStorage(target.id, target.title);
      trashed.push(trashedItem);
    }
    setRecipes((prev: Recipe[]): Recipe[] => prev.filter((r: Recipe): boolean => !idSet.has(r.id)));
    setTrashedRecipes((prev: Recipe[]): Recipe[] => [...prev, ...trashed]);
    showToast(`Moved ${targets.length} sample recipes to trash`);
  };

  const handlePermanentDeleteRecipe = async (id: string): Promise<void> => {
    const target =
      trashedRecipes.find((r: Recipe): boolean => r.id === id) || recipes.find((r: Recipe): boolean => r.id === id);
    await db.recipes.delete(id);
    await deleteRecipeFromStorage(id, target?.title);
    setTrashedRecipes((prev: Recipe[]): Recipe[] => prev.filter((r: Recipe): boolean => r.id !== id));
    setRecipes((prev: Recipe[]): Recipe[] => prev.filter((r: Recipe): boolean => r.id !== id));
  };

  const handleConfirmEmptyTrash = async (): Promise<void> => {
    for (const recipe of trashedRecipes) {
      await db.recipes.delete(recipe.id);
      await deleteRecipeFromStorage(recipe.id, recipe.title);
    }
    setTrashedRecipes([]);
    showToast("Trash emptied");
  };

  const handleToggleFavorite = async (id: string): Promise<void> => {
    const target = recipes.find((r: Recipe): boolean => r.id === id);
    if (!target) return;
    const updated: Recipe = { ...target, favorite: !target.favorite, updatedAt: new Date().toISOString() };
    await db.recipes.put(updated);
    await writeRecipeToStorage(updated);
    setRecipes((prev: Recipe[]): Recipe[] => prev.map((r: Recipe): Recipe => (r.id === id ? updated : r)));
  };

  const handleBatchDelete = async (recipeIds: string[]): Promise<void> => {
    const nowIso = new Date().toISOString();
    for (const id of recipeIds) {
      const target = recipes.find((r: Recipe): boolean => r.id === id);
      if (target) {
        await db.recipes.put({ ...target, deletedAt: nowIso, updatedAt: nowIso });
        await deleteRecipeFromStorage(target.id, target.title);
      }
    }
    await refreshAllData();
    showToast(`Moved ${recipeIds.length} recipes to trash`);
  };

  const handleBatchTag = async (recipeIds: string[], tag: string): Promise<void> => {
    const nowIso = new Date().toISOString();
    for (const id of recipeIds) {
      const target = recipes.find((r: Recipe): boolean => r.id === id);
      if (target && !target.tags.includes(tag)) {
        const updated = { ...target, tags: [...target.tags, tag], updatedAt: nowIso };
        await db.recipes.put(updated);
        await writeRecipeToStorage(updated);
      }
    }
    await refreshAllData();
    showToast(`Tagged ${recipeIds.length} recipes`);
  };

  const handleBatchExport = async (recipeIds: string[]): Promise<void> => {
    const targetRecipes = recipes.filter((r: Recipe): boolean => recipeIds.includes(r.id));
    if (targetRecipes.length === 0) return;
    const filename = `openrecipebook-batch-${targetRecipes.length}-recipes.zip`;
    const res = await saveFileWithPrompt({
      suggestedName: filename,
      mimeType: "application/zip",
      data: exportRecipesBatchZip(targetRecipes),
      description: "OpenRecipeBook Recipe Batch (.zip)",
      extensions: [".zip"]
    });
    if (res.ok) showToast(`Exported ${targetRecipes.length} recipes to ${res.savedPath || filename}`);
    else if (!res.canceled && res.error) showToast(`Export failed: ${res.error}`);
  };

  const handleSaveCollection = async (collection: Collection): Promise<void> => {
    await db.collections.put(collection);
    setCollections((prev: Collection[]): Collection[] => {
      const idx = prev.findIndex((c: Collection): boolean => c.id === collection.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = collection;
        return copy;
      }
      return [...prev, collection];
    });
    await persistMetadataToStorage();
  };

  const handleDeleteCollection = async (collectionId: string): Promise<void> => {
    await db.collections.delete(collectionId);
    if (activeCollectionId === collectionId) setActiveCollectionId(null);
    setCollections((prev: Collection[]): Collection[] => prev.filter((c: Collection): boolean => c.id !== collectionId));
    for (const r of recipes.filter((item: Recipe): boolean => item.collectionIds?.includes(collectionId) ?? false)) {
      const updated: Recipe = {
        ...r,
        collectionIds: r.collectionIds?.filter((id: string): boolean => id !== collectionId) || [],
        updatedAt: new Date().toISOString()
      };
      await db.recipes.put(updated);
      await writeRecipeToStorage(updated);
    }
    await persistMetadataToStorage();
    await refreshAllData();
  };

  const handleBatchAssignCollection = async (recipeIds: string[], collectionId: string): Promise<void> => {
    for (const id of recipeIds) {
      const r = recipes.find((rec: Recipe): boolean => rec.id === id);
      const existing = r?.collectionIds || [];
      if (r && !existing.includes(collectionId)) {
        const updated: Recipe = {
          ...r,
          collectionIds: [...existing, collectionId],
          updatedAt: new Date().toISOString()
        };
        await db.recipes.put(updated);
        await writeRecipeToStorage(updated);
      }
    }
    await persistMetadataToStorage();
    await refreshAllData();
    showToast(`Updated folder assignment for ${recipeIds.length} recipes`);
  };

  const handleSetCollectionRecipes = async (collectionId: string, selectedRecipeIds: string[]): Promise<void> => {
    const selectedSet = new Set(selectedRecipeIds);
    for (const r of recipes) {
      const currentIds = r.collectionIds || [];
      const shouldBeIn = selectedSet.has(r.id);
      if (currentIds.includes(collectionId) !== shouldBeIn) {
        const updated: Recipe = {
          ...r,
          collectionIds: shouldBeIn
            ? [...currentIds, collectionId]
            : currentIds.filter((id: string): boolean => id !== collectionId),
          updatedAt: new Date().toISOString()
        };
        await db.recipes.put(updated);
        await writeRecipeToStorage(updated);
      }
    }
    await persistMetadataToStorage();
    await refreshAllData();
    showToast(`Folder recipes updated (${selectedRecipeIds.length} selected)`);
  };

  const handleStorageFilesImported = async (result: AddStorageFilesResult): Promise<void> => {
    if (result.importedPhotos?.length) await saveImportedPhotosToDb(result.importedPhotos);
    for (const rec of result.importedRecipes) {
      await saveRecipe(rec);
      await writeRecipeToStorage(rec);
    }
    if (result.reviewCandidates.length > 0) setImportCandidates(result.reviewCandidates);
    await refreshAllData();
    if (result.importedRecipes.length > 0 && result.reviewCandidates.length === 0) {
      showToast(`Added ${result.importedRecipes.length} recipe(s) from storage`);
    }
  };

  const commitShoppingItems = async (items: ShoppingItem[], toastMsg: string, openTab: boolean): Promise<void> => {
    const primaryList = shoppingLists[0] || createDefaultShoppingList("Groceries");
    const updated = { ...primaryList, items: mergeShoppingItems(primaryList.items, items) };
    await db.shoppingLists.put(updated);
    await persistMetadataToStorage();
    setShoppingLists((prev: ShoppingList[]): ShoppingList[] =>
      prev.map((l: ShoppingList): ShoppingList => (l.id === updated.id ? updated : l))
    );
    showToast(toastMsg.replace("{list}", primaryList.name));
    if (openTab) setActiveTab("shopping");
  };

  const handleAddRecipeToShoppingList = async (recipe: Recipe, multiplier: number): Promise<void> => {
    const items = recipe.ingredientGroups.flatMap((g) =>
      g.items.map((item) => buildShoppingItemFromIngredient(item.raw, recipe.title, item.scalable === false ? 1 : multiplier))
    );
    await commitShoppingItems(items, `Added ${items.length} ingredients to {list}`, false);
  };

  const handleAddMealsToShoppingList = async (entries: MealPlanEntry[]): Promise<void> => {
    const newItems: ShoppingItem[] = [];
    for (const entry of entries) {
      if (entry.recipeId) {
        const rec = recipes.find((r: Recipe): boolean => r.id === entry.recipeId);
        if (rec) {
          for (const g of rec.ingredientGroups) {
            for (const item of g.items) {
              newItems.push(buildShoppingItemFromIngredient(item.raw, rec.title, item.scalable === false ? 1 : entry.multiplier));
            }
          }
        }
      } else if (entry.freeText) {
        newItems.push(buildShoppingItemFromIngredient(entry.freeText));
      }
    }
    if (newItems.length === 0) {
      showToast("No ingredients to add from these meals");
      return;
    }
    await commitShoppingItems(newItems, `Added ${newItems.length} items from the meal plan to {list}`, true);
  };

  const handleAddTotalsToShoppingList = async (
    totals: { text: string; aisle: string; quantity?: number; unit?: string }[]
  ): Promise<void> => {
    const newItems: ShoppingItem[] = totals.map((item) => ({
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      text: item.text,
      aisle: item.aisle || "Other",
      checked: false,
      quantity: item.quantity ? { kind: "single", value: item.quantity } : undefined,
      unit: item.unit
    }));
    await commitShoppingItems(newItems, `Added ${totals.length} combined ingredients to {list}`, true);
  };

  const handleConfirmImport = async (selected: Recipe[], duplicateAction: "skip" | "replace" | "keepBoth"): Promise<void> => {
    const existingTitles = new Set(recipes.map((r: Recipe): string => r.title.toLowerCase().trim()));
    for (const candidate of selected) {
      if (existingTitles.has(candidate.title.toLowerCase().trim())) {
        if (duplicateAction === "skip") continue;
        if (duplicateAction === "keepBoth") {
          const savedClone = await saveRecipe({
            ...candidate,
            id: `recipe-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            title: `${candidate.title} (Copy)`
          });
          await writeRecipeToStorage(savedClone);
          continue;
        }
      }
      await writeRecipeToStorage(await saveRecipe(candidate));
    }
    setImportCandidates(null);
    await refreshAllData();
    showToast(`Successfully imported ${selected.length} recipes`);
    setActiveTab("library");
  };

  return {
    showToast,
    savingPulse,
    recipes,
    trashedRecipes,
    shoppingLists,
    mealPlanEntries,
    combos,
    savedMenus,
    setSavedMenus,
    userIngredients,
    collections,
    activeCollectionId,
    setActiveCollectionId,
    locale,
    setLocale: (next: SupportedLocale): void => {
      setSavedLocale(next);
      setLocale(next);
    },
    showFirstRunSamplesModal,
    setShowFirstRunSamplesModal,
    showUserIngredientsModal,
    setShowUserIngredientsModal,
    showCookbookModal,
    setShowCookbookModal,
    cookbookInitialCollectionId,
    setCookbookInitialCollectionId,
    cookbookInitialRecipeId,
    setCookbookInitialRecipeId,
    showStorageModal,
    setShowStorageModal,
    showShortcutsModal,
    setShowShortcutsModal,
    emptyTrashConfirmOpen,
    setEmptyTrashConfirmOpen,
    isDraggingOver,
    activeTab,
    setActiveTab,
    selectedRecipeId,
    setSelectedRecipeId,
    editingRecipe,
    setEditingRecipe,
    sharedImportUrl,
    setSharedImportUrl,
    cookModeRecipe,
    setCookModeRecipe,
    cookModeMultiplier,
    setCookModeMultiplier,
    importCandidates,
    setImportCandidates,
    pendingBackupRestore,
    setPendingBackupRestore,
    persistMetadataToStorage,
    refreshAllData,
    processImportFile,
    handleSelectRecipe: (id: string): void => {
      setSelectedRecipeId(id);
      setActiveTab("recipe-view");
    },
    handleNewRecipe: (): void => {
      setEditingRecipe(undefined);
      setActiveTab("editor");
    },
    handleEditRecipe: (recipe: Recipe): void => {
      setEditingRecipe(recipe);
      setActiveTab("editor");
    },
    handlePersistRecipe,
    handleSaveRecipe,
    handleDuplicateRecipe,
    handleDeleteRecipe,
    handleRemoveSampleRecipes,
    handleRestoreRecipe,
    handlePermanentDeleteRecipe,
    handleEmptyTrash: (): void => setEmptyTrashConfirmOpen(true),
    handleConfirmEmptyTrash,
    handleToggleFavorite,
    handleBatchDelete,
    handleBatchTag,
    handleBatchExport,
    handleSaveCollection,
    handleDeleteCollection,
    handleBatchAssignCollection,
    handleSetCollectionRecipes,
    handleStorageFilesImported,
    handleAddRecipeToShoppingList,
    handleAddMealsToShoppingList,
    handleAddTotalsToShoppingList,
    handleConfirmImport
  };
}
