import type { FC, ReactElement } from "react";
import { db } from "../data/db";
import type { Collection, DictionaryIngredient, Recipe } from "../domain/recipe/types";
import { SAMPLE_RECIPES, DEFAULT_COLLECTIONS } from "../data/sampleRecipes";
import type { BackupArchiveData } from "../domain/export/ownFormat";
import type { BackupRestoreExecutionPlan } from "../domain/backup/backupDiff";
import { mergeUserIngredients } from "../domain/ingredients/ingredientInterop";
import { writeRecipeToStorage, type AddStorageFilesResult } from "../domain/storage/recipeStorageService";
import { t, type SupportedLocale } from "../i18n/strings";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CookModeView } from "../features/cook-mode/CookModeView";
import { ImportReviewModal } from "../features/import/ImportReviewModal";
import { UserIngredientsModal } from "../features/settings/UserIngredientsModal";
import { BackupRestoreDiffModal } from "../features/settings/BackupRestoreDiffModal";
import { CookbookBuilderModal } from "../features/cookbook/CookbookBuilderModal";
import { StorageLocationModal } from "../features/storage/StorageLocationModal";
import { executeBackupRestorePlan } from "./useLibrarySyncAndActions";

interface AppModalHostProps {
  locale: SupportedLocale;
  recipes: Recipe[];
  collections: Collection[];
  userIngredients: DictionaryIngredient[];
  cookModeRecipe: Recipe | null;
  cookModeMultiplier: number;
  onCloseCookMode: () => void;
  importCandidates: Recipe[] | null;
  onConfirmImport: (selected: Recipe[], duplicateAction: "skip" | "replace" | "keepBoth") => Promise<void>;
  onCancelImport: () => void;
  showUserIngredientsModal: boolean;
  onCloseUserIngredients: () => void;
  pendingBackupRestore: { backupData: BackupArchiveData; archiveFilename: string } | null;
  onCloseBackupRestore: () => void;
  showCookbookModal: boolean;
  cookbookInitialCollectionId?: string;
  cookbookInitialRecipeId?: string;
  onCloseCookbookModal: () => void;
  showStorageModal: boolean;
  onCloseStorageModal: () => void;
  onFilesImported: (result: AddStorageFilesResult) => Promise<void>;
  onOpenRecipe: (id: string) => void;
  onDeleteRecipeById: (id: string) => Promise<void>;
  emptyTrashConfirmOpen: boolean;
  onConfirmEmptyTrash: () => Promise<void>;
  onCancelEmptyTrash: () => void;
  showFirstRunSamplesModal: boolean;
  onCloseFirstRunSamples: () => void;
  showShortcutsModal: boolean;
  onCloseShortcuts: () => void;
  persistMetadataToStorage: () => Promise<void>;
  refreshAllData: () => Promise<void>;
  showToast: (msg: string) => void;
}

export const AppModalHost: FC<AppModalHostProps> = ({
  locale,
  recipes,
  collections,
  userIngredients,
  cookModeRecipe,
  cookModeMultiplier,
  onCloseCookMode,
  importCandidates,
  onConfirmImport,
  onCancelImport,
  showUserIngredientsModal,
  onCloseUserIngredients,
  pendingBackupRestore,
  onCloseBackupRestore,
  showCookbookModal,
  cookbookInitialCollectionId,
  cookbookInitialRecipeId,
  onCloseCookbookModal,
  showStorageModal,
  onCloseStorageModal,
  onFilesImported,
  onOpenRecipe,
  onDeleteRecipeById,
  emptyTrashConfirmOpen,
  onConfirmEmptyTrash,
  onCancelEmptyTrash,
  showFirstRunSamplesModal,
  onCloseFirstRunSamples,
  showShortcutsModal,
  onCloseShortcuts,
  persistMetadataToStorage,
  refreshAllData,
  showToast
}): ReactElement => (
  <>
    {cookModeRecipe && (
      <CookModeView recipe={cookModeRecipe} multiplier={cookModeMultiplier} onClose={onCloseCookMode} />
    )}

    {importCandidates && (
      <ImportReviewModal
        candidates={importCandidates}
        existingRecipes={recipes}
        onConfirmImport={onConfirmImport}
        onCancel={onCancelImport}
      />
    )}

    {showUserIngredientsModal && (
      <UserIngredientsModal
        userIngredients={userIngredients}
        onSaveIngredient={async (item: DictionaryIngredient): Promise<void> => {
          await db.userIngredients.put(item);
          await persistMetadataToStorage();
          await refreshAllData();
        }}
        onDeleteIngredient={async (id: string): Promise<void> => {
          await db.userIngredients.delete(id);
          await persistMetadataToStorage();
          await refreshAllData();
        }}
        onImportUserIngredients={async (items: DictionaryIngredient[]): Promise<void> => {
          const existing = await db.userIngredients.toArray();
          for (const item of mergeUserIngredients(existing, items).merged) {
            await db.userIngredients.put(item);
          }
          await persistMetadataToStorage();
          await refreshAllData();
        }}
        onClose={onCloseUserIngredients}
      />
    )}

    {pendingBackupRestore && (
      <BackupRestoreDiffModal
        currentRecipes={recipes}
        backupData={pendingBackupRestore.backupData}
        archiveFilename={pendingBackupRestore.archiveFilename}
        onApplyRestore={async (plan: BackupRestoreExecutionPlan, backupData: BackupArchiveData): Promise<void> => {
          const parts = await executeBackupRestorePlan(plan, backupData);
          await persistMetadataToStorage();
          await refreshAllData();
          onCloseBackupRestore();
          showToast(`Restore complete (${parts.join(", ")})`);
        }}
        onCancel={onCloseBackupRestore}
      />
    )}

    {showCookbookModal && (
      <CookbookBuilderModal
        recipes={recipes}
        collections={collections}
        userIngredients={userIngredients}
        initialCollectionId={cookbookInitialCollectionId}
        initialRecipeId={cookbookInitialRecipeId}
        onClose={onCloseCookbookModal}
      />
    )}

    {showStorageModal && (
      <StorageLocationModal
        recipes={recipes}
        onClose={onCloseStorageModal}
        onSyncFromStorage={refreshAllData}
        onFilesImported={onFilesImported}
        onOpenRecipe={onOpenRecipe}
        onDeleteRecipeById={onDeleteRecipeById}
      />
    )}

    <ConfirmDialog
      isOpen={emptyTrashConfirmOpen}
      title="Empty Trash"
      message="Permanently delete all items in trash? This action cannot be undone."
      confirmLabel="Empty Trash"
      isDanger
      onConfirm={onConfirmEmptyTrash}
      onCancel={onCancelEmptyTrash}
    />

    <Dialog
      isOpen={showFirstRunSamplesModal}
      onClose={(): void => {
        void db.settings.put({ key: "has_seeded_initial_recipes", value: true });
        onCloseFirstRunSamples();
      }}
      title={t("first_run_title", locale)}
      maxWidth={460}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <p style={{ margin: 0, lineHeight: 1.5 }}>{t("first_run_message", locale)}</p>
        <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <Button
            type="button"
            variant="secondary"
            data-testid="onboarding.start_empty_btn"
            onClick={async (): Promise<void> => {
              await db.settings.put({ key: "has_seeded_initial_recipes", value: true });
              onCloseFirstRunSamples();
            }}
          >
            {t("first_run_start_empty", locale)}
          </Button>
          <Button
            type="button"
            variant="primary"
            data-testid="onboarding.load_samples_btn"
            onClick={async (): Promise<void> => {
              for (const col of DEFAULT_COLLECTIONS) await db.collections.put(col);
              for (const sample of SAMPLE_RECIPES) {
                await db.recipes.put(sample);
                await writeRecipeToStorage(sample);
              }
              await db.settings.put({ key: "has_seeded_initial_recipes", value: true });
              await persistMetadataToStorage();
              onCloseFirstRunSamples();
              await refreshAllData();
            }}
          >
            {t("first_run_load_samples", locale)}
          </Button>
        </div>
      </div>
    </Dialog>

    <Dialog isOpen={showShortcutsModal} onClose={onCloseShortcuts} title="Keyboard Shortcuts" maxWidth={440}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: "0.9375rem" }}>
        {[
          ["Focus search", "/"],
          ["New recipe", "N"],
          ["Edit recipe (in view)", "E"],
          ["Cycle scaling (in view)", "S"],
          ["Cook mode (in view)", "C"],
          ["Close view or modal", "Esc"],
          ["Toggle shortcuts help", "?"]
        ].map(([label, keyText]): ReactElement => (
          <div key={keyText} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{label}</span>
            <kbd
              style={{
                background: "var(--surface-alt)",
                padding: "var(--px-2) var(--px-8)",
                borderRadius: 4,
                border: "var(--px-1) solid var(--border)"
              }}
            >
              {keyText}
            </kbd>
          </div>
        ))}
      </div>
    </Dialog>
  </>
);
