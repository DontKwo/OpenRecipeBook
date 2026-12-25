import type { FC, ReactElement } from "react";
import { db } from "../data/db";
import type { Combo, MealPlanEntry, Recipe, SavedMenu, ShoppingList } from "../domain/recipe/types";
import { SAMPLE_RECIPES, DEFAULT_COLLECTIONS } from "../data/sampleRecipes";
import { exportRecipeToJson, exportBackupZip, importBackupZip, type BackupArchiveData } from "../domain/export/ownFormat";
import { createDefaultShoppingList } from "../domain/shopping/shoppingService";
import { saveRecipe } from "../data/recipePersistence";
import { saveFileWithPrompt } from "../domain/export/fileSaveService";
import { writeRecipeToStorage } from "../domain/storage/recipeStorageService";
import { ToastProvider } from "../ui/Toast";
import { RecipeLibrary } from "../features/library/RecipeLibrary";
import { RecipeView } from "../features/recipe-view/RecipeView";
import { RecipeEditor } from "../features/editor/RecipeEditor";
import { IngredientTotalsView } from "../features/totals/IngredientTotalsView";
import { ShoppingListView } from "../features/shopping/ShoppingListView";
import { MealPlannerView } from "../features/planner/MealPlannerView";
import { SettingsView } from "../features/settings/SettingsView";
import { ComponentGallery } from "../features/gallery/ComponentGallery";
import { useAppController } from "./useAppController";
import { AppNavigationShell, MobileBottomNav } from "./AppNavigationShell";
import { AppModalHost } from "./AppModalHost";
import styles from "./AppShell.module.css";

function AppContent(): ReactElement {
  const ctrl = useAppController();
  const activeRecipe = ctrl.recipes.find((r: Recipe): boolean => r.id === ctrl.selectedRecipeId);

  const exportFullBackup = async (): Promise<void> => {
    try {
      const [storedRecipes, storedPhotos, storedCols, storedMeals, storedLists, storedCombos, storedIngs] =
        await Promise.all([
          db.recipes.toArray(),
          db.photos.toArray(),
          db.collections.toArray(),
          db.mealPlan.toArray(),
          db.shoppingLists.toArray(),
          db.combos.toArray(),
          db.userIngredients.toArray()
        ]);
      const activeExportRecipes = storedRecipes.filter((r: Recipe): boolean => !r.deletedAt);
      const serializedPhotos: Array<{ id: string; blob: Uint8Array }> = [];
      for (const photo of storedPhotos) {
        try {
          const blobSource = photo.hero || photo.thumb;
          if (blobSource && typeof blobSource.arrayBuffer === "function") {
            serializedPhotos.push({ id: photo.id, blob: new Uint8Array(await blobSource.arrayBuffer()) });
          }
        } catch {
          // Skip unreadable photo blob without failing backup
        }
      }
      const payload: BackupArchiveData = {
        manifest: {
          format: "openrecipebook-library",
          version: 1,
          exportedAt: new Date().toISOString(),
          appVersion: __APP_VERSION__,
          counts: { recipes: activeExportRecipes.length, photos: serializedPhotos.length }
        },
        recipes: activeExportRecipes,
        photos: serializedPhotos,
        collections: storedCols,
        mealPlan: storedMeals,
        shoppingLists: storedLists,
        combos: storedCombos,
        userIngredients: storedIngs
      };
      const suggested = `openrecipebook-backup-${new Date().toISOString().split("T")[0]}.openrecipebook.zip`;
      const res = await saveFileWithPrompt({
        suggestedName: suggested,
        mimeType: "application/zip",
        data: exportBackupZip(payload),
        description: "OpenRecipeBook Full Library Backup",
        extensions: [".zip"]
      });
      if (res.canceled) ctrl.showToast("Library backup export canceled");
      else if (!res.ok) ctrl.showToast(`Backup export failed: ${res.error || "Unable to save file"}`);
      else ctrl.showToast(`Exported ${activeExportRecipes.length} recipe(s) to ${res.savedPath || suggested}`);
    } catch (err: unknown) {
      ctrl.showToast(`Backup export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className={styles.shellContainer}>
      <AppNavigationShell
        activeTab={ctrl.activeTab}
        locale={ctrl.locale}
        isDraggingOver={ctrl.isDraggingOver}
        onSelectTab={ctrl.setActiveTab}
        onNewRecipe={ctrl.handleNewRecipe}
      />

      <main
        className={`${styles.mainContent} ${ctrl.savingPulse ? "ui-pulse-confirm" : ""}`.trim()}
        data-pulse={ctrl.savingPulse ? "true" : undefined}
      >
        {ctrl.activeTab === "library" && (
          <RecipeLibrary
            recipes={ctrl.recipes}
            collections={ctrl.collections}
            activeCollectionId={ctrl.activeCollectionId}
            onSelectCollection={ctrl.setActiveCollectionId}
            onSaveCollection={ctrl.handleSaveCollection}
            onDeleteCollection={ctrl.handleDeleteCollection}
            onBatchAssignCollection={ctrl.handleBatchAssignCollection}
            onSaveFolderRecipes={ctrl.handleSetCollectionRecipes}
            onUpdateRecipe={ctrl.handlePersistRecipe}
            onSelectRecipe={ctrl.handleSelectRecipe}
            onNewRecipe={ctrl.handleNewRecipe}
            onImportFile={(): void => ctrl.setActiveTab("settings")}
            onLoadSamples={async (): Promise<void> => {
              for (const col of DEFAULT_COLLECTIONS) await db.collections.put(col);
              for (const sample of SAMPLE_RECIPES) {
                const saved = await saveRecipe(sample);
                await writeRecipeToStorage(saved);
              }
              await ctrl.refreshAllData();
            }}
            onToggleFavorite={ctrl.handleToggleFavorite}
            onOpenCookbookBuilder={(colId?: string): void => {
              ctrl.setCookbookInitialCollectionId(colId);
              ctrl.setShowCookbookModal(true);
            }}
            onBatchDelete={ctrl.handleBatchDelete}
            onBatchTag={ctrl.handleBatchTag}
            onBatchExport={ctrl.handleBatchExport}
            onBatchTotals={(): void => ctrl.setActiveTab("totals")}
          />
        )}

        {ctrl.activeTab === "recipe-view" && activeRecipe && (
          <RecipeView
            recipe={activeRecipe}
            collections={ctrl.collections}
            userIngredients={ctrl.userIngredients}
            onBack={(): void => ctrl.setActiveTab("library")}
            onEdit={(): void => ctrl.handleEditRecipe(activeRecipe)}
            onDelete={(): void => {
              void ctrl.handleDeleteRecipe(activeRecipe.id);
            }}
            onExport={async (): Promise<void> => {
              const suggested = `${activeRecipe.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.recipe.json`;
              const res = await saveFileWithPrompt({
                suggestedName: suggested,
                mimeType: "application/json;charset=utf-8",
                data: exportRecipeToJson(activeRecipe),
                description: "OpenRecipeBook Recipe JSON",
                extensions: [".json"]
              });
              if (res.ok) ctrl.showToast(`Exported "${activeRecipe.title}" to ${res.savedPath || suggested}`);
              else if (!res.canceled && res.error) ctrl.showToast(`Export failed: ${res.error}`);
            }}
            onToggleFavorite={(): void => {
              void ctrl.handleToggleFavorite(activeRecipe.id);
            }}
            onOpenCookMode={(multiplier = 1): void => {
              ctrl.setCookModeRecipe(activeRecipe);
              ctrl.setCookModeMultiplier(multiplier);
            }}
            onAddToShoppingList={(): void => {
              void ctrl.handleAddRecipeToShoppingList(activeRecipe);
            }}
            onPrintRecipe={(recipeId: string): void => {
              ctrl.setCookbookInitialRecipeId(recipeId);
              ctrl.setShowCookbookModal(true);
            }}
            onUpdateRecipe={ctrl.handlePersistRecipe}
            onDuplicateRecipe={ctrl.handleDuplicateRecipe}
            onSaveCollection={ctrl.handleSaveCollection}
          />
        )}

        {ctrl.activeTab === "editor" && (
          <RecipeEditor
            initialRecipe={ctrl.editingRecipe}
            initialImportUrl={ctrl.sharedImportUrl}
            collections={ctrl.collections}
            userIngredients={ctrl.userIngredients}
            onSave={async (savedRecipe: Recipe): Promise<void> => {
              await ctrl.handleSaveRecipe(savedRecipe);
              ctrl.setSharedImportUrl(undefined);
            }}
            onCancel={(): void => {
              ctrl.setSharedImportUrl(undefined);
              ctrl.setActiveTab(ctrl.editingRecipe ? "recipe-view" : "library");
            }}
          />
        )}

        {ctrl.activeTab === "totals" && (
          <IngredientTotalsView
            recipes={ctrl.recipes}
            collections={ctrl.collections}
            combos={ctrl.combos}
            userIngredients={ctrl.userIngredients}
            onOpenUserIngredients={(): void => ctrl.setShowUserIngredientsModal(true)}
            onAddTotalsToShoppingList={ctrl.handleAddTotalsToShoppingList}
            onSaveCombo={async (combo: Combo): Promise<void> => {
              await db.combos.put(combo);
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
            }}
            onDeleteCombo={async (id: string): Promise<void> => {
              await db.combos.delete(id);
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
            }}
          />
        )}

        {ctrl.activeTab === "planner" && (
          <MealPlannerView
            entries={ctrl.mealPlanEntries}
            recipes={ctrl.recipes}
            savedMenus={ctrl.savedMenus}
            onSaveEntry={async (entry: MealPlanEntry): Promise<void> => {
              await db.mealPlan.put(entry);
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
            }}
            onSaveMultipleEntries={async (newEntries: MealPlanEntry[]): Promise<void> => {
              for (const entry of newEntries) await db.mealPlan.put(entry);
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
            }}
            onDeleteEntry={async (id: string): Promise<void> => {
              const target = ctrl.mealPlanEntries.find((e: MealPlanEntry): boolean => e.id === id);
              await db.mealPlan.delete(id);
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
              if (target) {
                ctrl.showToast({
                  message: "Meal removed from plan",
                  undo: (): void => {
                    void (async (): Promise<void> => {
                      await db.mealPlan.put(target);
                      await ctrl.refreshAllData();
                    })();
                  }
                });
              }
            }}
            onAddMealsToShoppingList={ctrl.handleAddWeekMealsToShoppingList}
            onSaveMenu={async (menu: SavedMenu): Promise<void> => {
              const updated = [...ctrl.savedMenus.filter((m: SavedMenu): boolean => m.id !== menu.id), menu];
              await db.settings.put({ key: "savedMenus", value: updated });
              ctrl.setSavedMenus(updated);
            }}
            onDeleteMenu={async (id: string): Promise<void> => {
              const updated = ctrl.savedMenus.filter((m: SavedMenu): boolean => m.id !== id);
              await db.settings.put({ key: "savedMenus", value: updated });
              ctrl.setSavedMenus(updated);
            }}
          />
        )}

        {ctrl.activeTab === "shopping" && (
          <ShoppingListView
            lists={ctrl.shoppingLists}
            onSaveList={async (updatedList: ShoppingList): Promise<void> => {
              await db.shoppingLists.put(updatedList);
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
            }}
            onCreateList={async (name: string): Promise<void> => {
              await db.shoppingLists.add(createDefaultShoppingList(name));
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
            }}
            onDeleteList={async (listId: string): Promise<void> => {
              await db.shoppingLists.delete(listId);
              await ctrl.persistMetadataToStorage();
              await ctrl.refreshAllData();
            }}
            onOpenPlanner={(): void => ctrl.setActiveTab("planner")}
          />
        )}

        {ctrl.activeTab === "settings" && (
          <SettingsView
            locale={ctrl.locale}
            onLocaleChange={ctrl.setLocale}
            onExportFullBackup={exportFullBackup}
            onRestoreFullBackup={async (file: File): Promise<void> => {
              try {
                ctrl.setPendingBackupRestore({
                  backupData: importBackupZip(new Uint8Array(await file.arrayBuffer())),
                  archiveFilename: file.name
                });
              } catch (err: unknown) {
                ctrl.showToast(
                  `Invalid OpenRecipeBook backup archive (${err instanceof Error ? err.message : String(err)}). Use Import File for third-party archives.`
                );
              }
            }}
            onImportRecipes={ctrl.processImportFile}
            onOpenUserIngredients={(): void => ctrl.setShowUserIngredientsModal(true)}
            onOpenStorageModal={(): void => ctrl.setShowStorageModal(true)}
            onSyncFromStorage={ctrl.refreshAllData}
            recipes={ctrl.recipes}
            recipeCount={ctrl.recipes.length}
            trashedRecipes={ctrl.trashedRecipes}
            onRestoreRecipe={ctrl.handleRestoreRecipe}
            onPermanentDeleteRecipe={ctrl.handlePermanentDeleteRecipe}
            onEmptyTrash={ctrl.handleEmptyTrash}
            onRemoveSampleRecipes={ctrl.handleRemoveSampleRecipes}
          />
        )}

        {ctrl.activeTab === "gallery" && <ComponentGallery />}
      </main>

      <MobileBottomNav activeTab={ctrl.activeTab} onSelectTab={ctrl.setActiveTab} />

      <AppModalHost
        locale={ctrl.locale}
        recipes={ctrl.recipes}
        collections={ctrl.collections}
        userIngredients={ctrl.userIngredients}
        cookModeRecipe={ctrl.cookModeRecipe}
        cookModeMultiplier={ctrl.cookModeMultiplier}
        onCloseCookMode={(): void => ctrl.setCookModeRecipe(null)}
        importCandidates={ctrl.importCandidates}
        onConfirmImport={ctrl.handleConfirmImport}
        onCancelImport={(): void => ctrl.setImportCandidates(null)}
        showUserIngredientsModal={ctrl.showUserIngredientsModal}
        onCloseUserIngredients={(): void => ctrl.setShowUserIngredientsModal(false)}
        pendingBackupRestore={ctrl.pendingBackupRestore}
        onCloseBackupRestore={(): void => ctrl.setPendingBackupRestore(null)}
        showCookbookModal={ctrl.showCookbookModal}
        cookbookInitialCollectionId={ctrl.cookbookInitialCollectionId}
        cookbookInitialRecipeId={ctrl.cookbookInitialRecipeId}
        onCloseCookbookModal={(): void => {
          ctrl.setShowCookbookModal(false);
          ctrl.setCookbookInitialCollectionId(undefined);
          ctrl.setCookbookInitialRecipeId(undefined);
        }}
        showStorageModal={ctrl.showStorageModal}
        onCloseStorageModal={(): void => ctrl.setShowStorageModal(false)}
        onFilesImported={ctrl.handleStorageFilesImported}
        onOpenRecipe={ctrl.handleSelectRecipe}
        onDeleteRecipeById={ctrl.handlePermanentDeleteRecipe}
        emptyTrashConfirmOpen={ctrl.emptyTrashConfirmOpen}
        onConfirmEmptyTrash={ctrl.handleConfirmEmptyTrash}
        onCancelEmptyTrash={(): void => ctrl.setEmptyTrashConfirmOpen(false)}
        showFirstRunSamplesModal={ctrl.showFirstRunSamplesModal}
        onCloseFirstRunSamples={(): void => ctrl.setShowFirstRunSamplesModal(false)}
        showShortcutsModal={ctrl.showShortcutsModal}
        onCloseShortcuts={(): void => ctrl.setShowShortcutsModal(false)}
        persistMetadataToStorage={ctrl.persistMetadataToStorage}
        refreshAllData={ctrl.refreshAllData}
        showToast={ctrl.showToast}
      />
    </div>
  );
}

export const App: FC = (): ReactElement => (
  <ToastProvider>
    <AppContent />
  </ToastProvider>
);
