import type { ChangeEvent, FC, ReactElement } from "react";
import type { Collection, Recipe } from "../../domain/recipe/types";
import type { SortField } from "../../domain/recipe/search";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { FolderManagerModal } from "../collections/FolderManagerModal";
import { AddRecipesToFolderModal } from "../collections/AddRecipesToFolderModal";
import { RecipeFilterModal } from "./RecipeFilterModal";

interface LibraryModalsProps {
  showFilterModal: boolean;
  onCloseFilterModal: () => void;
  sortBy: SortField;
  onSortChange: (sort: SortField) => void;
  selectedCourse: string;
  onCourseChange: (course: string) => void;
  coursesList: string[];
  minRating: number;
  onMinRatingChange: (rating: number) => void;
  maxMinutes: number | undefined;
  onMaxMinutesChange: (minutes: number | undefined) => void;
  onlyHasPhoto: boolean;
  onOnlyHasPhotoChange: (hasPhoto: boolean) => void;
  onResetFilters: () => void;
  showFolderModal: boolean;
  onCloseFolderModal: () => void;
  collections: Collection[];
  recipes: Recipe[];
  onSaveCollection?: (collection: Collection) => Promise<void> | void;
  onDeleteCollection?: (collectionId: string) => Promise<void> | void;
  onOpenCollection: (colId: string) => void;
  addRecipesTargetCollection?: Collection;
  onOpenAddRecipesFolder: (colId: string) => void;
  onCloseAddRecipesFolder: () => void;
  onSaveFolderRecipes?: (collectionId: string, selectedRecipeIds: string[]) => Promise<void> | void;
  showBatchFolderModal: boolean;
  onCloseBatchFolderModal: () => void;
  selectedCount: number;
  batchTargetFolderId: string;
  onChangeBatchTargetFolderId: (id: string) => void;
  onAssignBatchFolder: () => void;
  showBatchDeleteConfirm: boolean;
  onConfirmBatchDelete: () => void;
  onCancelBatchDelete: () => void;
}

export const LibraryModals: FC<LibraryModalsProps> = ({
  showFilterModal,
  onCloseFilterModal,
  sortBy,
  onSortChange,
  selectedCourse,
  onCourseChange,
  coursesList,
  minRating,
  onMinRatingChange,
  maxMinutes,
  onMaxMinutesChange,
  onlyHasPhoto,
  onOnlyHasPhotoChange,
  onResetFilters,
  showFolderModal,
  onCloseFolderModal,
  collections,
  recipes,
  onSaveCollection,
  onDeleteCollection,
  onOpenCollection,
  addRecipesTargetCollection,
  onOpenAddRecipesFolder,
  onCloseAddRecipesFolder,
  onSaveFolderRecipes,
  showBatchFolderModal,
  onCloseBatchFolderModal,
  selectedCount,
  batchTargetFolderId,
  onChangeBatchTargetFolderId,
  onAssignBatchFolder,
  showBatchDeleteConfirm,
  onConfirmBatchDelete,
  onCancelBatchDelete
}): ReactElement => (
  <>
    <RecipeFilterModal
      isOpen={showFilterModal}
      onClose={onCloseFilterModal}
      sortBy={sortBy}
      onSortChange={onSortChange}
      selectedCourse={selectedCourse}
      onCourseChange={onCourseChange}
      availableCourses={coursesList}
      minRating={minRating}
      onMinRatingChange={onMinRatingChange}
      maxMinutes={maxMinutes}
      onMaxMinutesChange={onMaxMinutesChange}
      onlyHasPhoto={onlyHasPhoto}
      onOnlyHasPhotoChange={onOnlyHasPhotoChange}
      onResetFilters={onResetFilters}
    />

    {showFolderModal && onSaveCollection && onDeleteCollection && (
      <FolderManagerModal
        collections={collections}
        recipes={recipes}
        onSaveCollection={onSaveCollection}
        onDeleteCollection={onDeleteCollection}
        onOpenCollection={onOpenCollection}
        onAddRecipesToCollection={onSaveFolderRecipes ? onOpenAddRecipesFolder : undefined}
        onClose={onCloseFolderModal}
      />
    )}

    {addRecipesTargetCollection && onSaveFolderRecipes && (
      <AddRecipesToFolderModal
        collection={addRecipesTargetCollection}
        recipes={recipes}
        onSaveFolderRecipes={onSaveFolderRecipes}
        onClose={onCloseAddRecipesFolder}
      />
    )}

    {showBatchFolderModal && (
      <Dialog
        isOpen
        title={`Add ${selectedCount} Recipe(s) to Folder`}
        onClose={onCloseBatchFolderModal}
        maxWidth={400}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, width: "100%" }}>
            <Button type="button" variant="secondary" data-testid="library.batch_folder_cancel_btn" onClick={onCloseBatchFolderModal}>
              Cancel
            </Button>
            <Button type="button" variant="primary" data-testid="library.batch_folder_assign_btn" onClick={onAssignBatchFolder} disabled={!batchTargetFolderId}>
              Assign
            </Button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: "0.875rem", color: "var(--muted)" }}>
            Choose a folder for selected recipes:
          </label>
          <select
            data-testid="library.batch_folder_select"
            aria-label="Target folder for selected recipes"
            value={batchTargetFolderId}
            onChange={(e: ChangeEvent<HTMLSelectElement>): void => onChangeBatchTargetFolderId(e.target.value)}
            style={{
              padding: "var(--px-8) var(--px-12)",
              borderRadius: "var(--radius-md)",
              border: "var(--px-1) solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)"
            }}
          >
            <option value="">Select a folder...</option>
            {collections.map((col: Collection): ReactElement => (
              <option key={col.id} value={col.id}>
                {col.name}
              </option>
            ))}
          </select>
        </div>
      </Dialog>
    )}

    {showBatchDeleteConfirm && (
      <ConfirmDialog
        isOpen
        title="Delete Recipes"
        message={`Are you sure you want to delete ${selectedCount} recipe(s)? This action cannot be undone.`} // noqa: 67
        confirmLabel="Delete"
        isDanger
        onConfirm={onConfirmBatchDelete}
        onCancel={onCancelBatchDelete}
      />
    )}
  </>
);
