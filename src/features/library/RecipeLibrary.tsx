import { useState, useMemo, type FC, type ReactElement } from "react";
import type { Recipe, Collection } from "../../domain/recipe/types";
import { RecipeSearchEngine, type SortField } from "../../domain/recipe/search";
import { PlusIcon, FolderIcon, PrinterIcon, UploadIcon, TrashIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import { useToast } from "../../ui/Toast";
import { LibraryControlsBar } from "./LibraryControlsBar";
import { RecipeLibraryCard } from "./RecipeLibraryCards";
import { LibraryModals } from "./LibraryModals";
import styles from "./RecipeLibrary.module.css";

export interface RecipeLibraryProps {
  active: boolean;
  recipes: Recipe[];
  collections?: Collection[];
  activeCollectionId?: string | null;
  onSelectCollection?: (collectionId: string | null) => void;
  onSaveCollection?: (collection: Collection) => Promise<void> | void;
  onDeleteCollection?: (collectionId: string) => Promise<void> | void;
  onBatchAssignCollection?: (recipeIds: string[], collectionId: string) => void;
  onSaveFolderRecipes?: (collectionId: string, selectedRecipeIds: string[]) => Promise<void> | void;
  onUpdateRecipe?: (recipe: Recipe) => void;
  onSelectRecipe: (recipeId: string) => void;
  onNewRecipe: () => void;
  onImportFile: () => void;
  onLoadSamples: () => void;
  onToggleFavorite: (recipeId: string) => void;
  onOpenCookbookBuilder?: (collectionId?: string) => void;
  onBatchDelete?: (recipeIds: string[]) => void;
  onBatchTag?: (recipeIds: string[], tag: string) => void;
  onBatchExport?: (recipeIds: string[]) => void;
  onBatchTotals?: (recipeIds: string[]) => void;
}

export const RecipeLibrary: FC<RecipeLibraryProps> = ({
  active,
  recipes,
  collections = [],
  activeCollectionId,
  onSelectCollection,
  onSaveCollection,
  onDeleteCollection,
  onBatchAssignCollection,
  onSaveFolderRecipes,
  onSelectRecipe,
  onNewRecipe,
  onImportFile,
  onLoadSamples,
  onToggleFavorite,
  onOpenCookbookBuilder,
  onBatchDelete
}): ReactElement | null => {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCourse, setSelectedCourse] = useState<string>("");
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [minRating, setMinRating] = useState<number>(0);
  const [maxMinutes, setMaxMinutes] = useState<number | undefined>(undefined);
  const [onlyHasPhoto, setOnlyHasPhoto] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortField>("recentAdded");
  const [viewMode, setViewMode] = useState<"list" | "expanded" | "grid">(
    () => (localStorage.getItem("orb_library_view") as "list" | "expanded" | "grid") || "grid"
  );

  const [showFilterModal, setShowFilterModal] = useState<boolean>(false);
  const [showFolderModal, setShowFolderModal] = useState<boolean>(false);
  const [addRecipesFolderId, setAddRecipesFolderId] = useState<string | null>(null);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState<boolean>(false);
  const [showBatchFolderModal, setShowBatchFolderModal] = useState<boolean>(false);
  const [batchTargetFolderId, setBatchTargetFolderId] = useState<string>("");

  const searchEngine = useMemo(() => {
    const engine = new RecipeSearchEngine();
    engine.indexRecipes(recipes);
    return engine;
  }, [recipes]);

  const coursesList = useMemo((): string[] => {
    const set = new Set<string>();
    for (const r of recipes) {
      for (const c of r.courses) {
        if (c) set.add(c);
      }
    }
    return Array.from(set).sort();
  }, [recipes]);

  const activeCollection = useMemo((): Collection | undefined => {
    if (!activeCollectionId) return undefined;
    return collections.find((c: Collection): boolean => c.id === activeCollectionId);
  }, [collections, activeCollectionId]);

  const addRecipesTargetCollection = useMemo((): Collection | undefined => {
    if (!addRecipesFolderId) return undefined;
    return collections.find((c: Collection): boolean => c.id === addRecipesFolderId);
  }, [collections, addRecipesFolderId]);

  const activeCollectionRecipeCount = useMemo((): number => {
    if (!activeCollectionId) return 0;
    return recipes.filter((r: Recipe): boolean => r.collectionIds?.includes(activeCollectionId) ?? false).length;
  }, [recipes, activeCollectionId]);

  const activeFilterCount = [Boolean(selectedCourse), minRating > 0, maxMinutes !== undefined, onlyHasPhoto].filter(
    Boolean
  ).length;

  const handleResetFilters = (): void => {
    setSelectedCourse("");
    setMinRating(0);
    setMaxMinutes(undefined);
    setOnlyHasPhoto(false);
  };

  const filteredRecipes = useMemo((): Recipe[] => {
    const list = searchEngine.queryRecipes(
      recipes,
      searchQuery,
      {
        course: selectedCourse || undefined,
        onlyFavorites,
        minRating: minRating > 0 ? minRating : undefined,
        maxMinutes,
        hasPhoto: onlyHasPhoto ? true : undefined
      },
      sortBy
    );
    if (!activeCollectionId) return list;
    return list.filter((r: Recipe): boolean => Boolean(r.collectionIds?.includes(activeCollectionId)));
  }, [
    searchEngine,
    recipes,
    searchQuery,
    selectedCourse,
    onlyFavorites,
    minRating,
    maxMinutes,
    onlyHasPhoto,
    sortBy,
    activeCollectionId
  ]);

  const matchingCollections = useMemo((): Collection[] => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return collections.filter(
      (col: Collection): boolean =>
        col.name.toLowerCase().includes(q) || Boolean(col.description?.toLowerCase().includes(q))
    );
  }, [collections, searchQuery]);

  const toggleSelectRecipe = (id: string): void => {
    setSelectedIds((prev: Set<string>): Set<string> => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSurpriseMe = (): void => {
    const pool = filteredRecipes.length > 0 ? filteredRecipes : recipes;
    if (pool.length === 0) {
      showToast("No recipes available to pick from");
      return;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    onSelectRecipe(chosen.id);
    showToast(`Picked "${chosen.title}"!`);
  };

  if (!active) return null;
  if (recipes.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "var(--space-8) var(--space-4)", maxWidth: "var(--px-480)", margin: "0 auto" }}>
        <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "clamp(1.4rem, 5vw, 2rem)", marginBottom: "var(--space-3)" }}>
          Your Recipe Book is Empty
        </h2>
        <p style={{ color: "var(--muted)", marginBottom: "var(--space-6)" }}>
          Start building your collection, add recipe files to your storage folder, or explore sample recipes.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <Button type="button" variant="primary" data-testid="library.empty_load_samples_btn" onClick={onLoadSamples}>
            Load Sample Recipes
          </Button>
          <Button
            type="button"
            variant="secondary"
            data-testid="library.empty_new_recipe_btn"
            icon={<PlusIcon width={18} height={18} />}
            onClick={onNewRecipe}
          >
            Add a Recipe
          </Button>
          <Button
            type="button"
            variant="ghost"
            data-testid="library.empty_import_btn"
            icon={<UploadIcon width={16} height={16} />}
            onClick={onImportFile}
          >
            Import from File
          </Button>
        </div>
      </div>
    );
  }

  const isEmptyFolderWithoutQuery = Boolean(
    activeCollection &&
      activeCollectionRecipeCount === 0 &&
      !searchQuery.trim() &&
      activeFilterCount === 0 &&
      !onlyFavorites
  );

  return (
    <div className={styles.libraryContainer}>
      <header className={styles.libraryHeading}>
        <h1>Recipes</h1>
        <span aria-live="polite">{filteredRecipes.length} {filteredRecipes.length === 1 ? "recipe" : "recipes"}</span>
      </header>
      <LibraryControlsBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        activeFilterCount={activeFilterCount}
        onOpenFilterModal={(): void => setShowFilterModal(true)}
        onSurpriseMe={handleSurpriseMe}
        viewMode={viewMode}
        onChangeViewMode={(mode): void => {
          setViewMode(mode);
          localStorage.setItem("orb_library_view", mode);
        }}
        isMultiSelectMode={isMultiSelectMode}
        onToggleMultiSelect={(): void => {
          if (isMultiSelectMode) setSelectedIds(new Set());
          setIsMultiSelectMode(!isMultiSelectMode);
        }}
        onOpenCookbookBuilder={onOpenCookbookBuilder ? (): void => onOpenCookbookBuilder() : undefined}
        onImportFile={onImportFile}
        onOpenFolderModal={(): void => setShowFolderModal(true)}
        collections={collections}
        activeCollectionId={activeCollectionId}
        onlyFavorites={onlyFavorites}
        onSelectAllRecipes={(): void => {
          onSelectCollection?.(null);
          setOnlyFavorites(false);
        }}
        onToggleFavorites={(): void => {
          setOnlyFavorites(!onlyFavorites);
          if (!onlyFavorites) onSelectCollection?.(null);
        }}
        onToggleCollectionChip={(colId: string): void => {
          setOnlyFavorites(false);
          onSelectCollection?.(activeCollectionId === colId ? null : colId);
        }}
      />

      {activeCollection && (
        <div className={styles.activeFolderBanner}>
          <div className={styles.activeFolderInfo}>
            <FolderIcon width={20} height={20} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <div>
              <h2 className={styles.activeFolderTitle}>{activeCollection.name}</h2>
              <span className={styles.activeFolderCount}>
                {activeCollectionRecipeCount} {activeCollectionRecipeCount === 1 ? "recipe" : "recipes"}
              </span>
            </div>
          </div>
          <div className={styles.activeFolderActions}>
            {onSaveFolderRecipes && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                data-testid="library.folder_add_recipes_btn"
                icon={<PlusIcon width={15} height={15} />}
                onClick={(): void => setAddRecipesFolderId(activeCollection.id)}
              >
                Add Recipes
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="library.manage_folders_btn"
              onClick={(): void => setShowFolderModal(true)}
            >
              Manage Folders
            </Button>
            {onOpenCookbookBuilder && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="library.print_folder_btn"
                icon={<PrinterIcon width={15} height={15} />}
                onClick={(): void => onOpenCookbookBuilder(activeCollection.id)}
              >
                Print Folder
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="library.all_recipes_btn"
              onClick={(): void => onSelectCollection?.(null)}
            >
              All Recipes
            </Button>
          </div>
        </div>
      )}

      {matchingCollections.length > 0 && (
        <div className={styles.matchingFoldersContainer}>
          <div className={styles.matchingFoldersHeader}>
            <FolderIcon width={16} height={16} style={{ color: "var(--accent)" }} />
            <span>Matching Folders ({matchingCollections.length})</span>
          </div>
          <div className={styles.matchingFoldersList}>
            {matchingCollections.map((col: Collection): ReactElement => {
              const count = recipes.filter((r: Recipe): boolean => r.collectionIds?.includes(col.id) ?? false).length;
              const isSelected = activeCollectionId === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  data-testid="library.folder_search_card"
                  className={`${styles.folderSearchCard} ${isSelected ? styles.folderSearchCardActive : ""}`}
                  onClick={(): void => {
                    setOnlyFavorites(false);
                    onSelectCollection?.(isSelected ? null : col.id);
                  }}
                >
                  <div className={styles.folderCardIconWrap}>
                    <FolderIcon width={20} height={20} />
                  </div>
                  <div className={styles.folderCardBody}>
                    <div className={styles.folderCardTitleRow}>
                      <span className={styles.folderCardTitle}>{col.name}</span>
                      <span className={styles.folderCardBadge}>
                        {count} {count === 1 ? "recipe" : "recipes"}
                      </span>
                    </div>
                    {col.description && <p className={styles.folderCardDesc}>{col.description}</p>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isEmptyFolderWithoutQuery && activeCollection ? (
        <div style={{ textAlign: "center", padding: "var(--space-8) var(--space-4)", color: "var(--muted)" }}>
          <p style={{ fontSize: "1.125rem", marginBottom: "var(--space-3)", color: "var(--text)" }}>
            Folder &ldquo;{activeCollection.name}&rdquo; is empty.
          </p>
          <p style={{ fontSize: "0.9375rem", marginBottom: "var(--space-4)" }}>
            Search or select recipes from your cookbook to add into this folder.
          </p>
          {onSaveFolderRecipes && (
            <Button
              type="button"
              variant="primary"
              data-testid="library.empty_folder_add_btn"
              icon={<PlusIcon width={16} height={16} />}
              onClick={(): void => setAddRecipesFolderId(activeCollection.id)}
            >
              Select or Search Recipes to Add
            </Button>
          )}
        </div>
      ) : filteredRecipes.length === 0 ? (
        <div style={{ textAlign: "center", padding: "var(--space-8) var(--space-4)", color: "var(--muted)" }}>
          <p style={{ fontSize: "1.125rem", marginBottom: "var(--space-2)" }}>
            {matchingCollections.length > 0
              ? `No individual recipes matched, but found ${matchingCollections.length} folder${matchingCollections.length > 1 ? "s" : ""} above.`
              : "No recipes matched your search or filters."}
          </p>
          <Button
            type="button"
            variant="secondary"
            data-testid="library.clear_filters_btn"
            onClick={(): void => {
              setSearchQuery("");
              handleResetFilters();
              onSelectCollection?.(null);
              setOnlyFavorites(false);
            }}
          >
            Clear Search & Filters
          </Button>
        </div>
      ) : (
        <div
          className={
            viewMode === "grid"
              ? styles.grid
              : viewMode === "expanded"
              ? styles.expandedList
              : styles.list
          }
        >
          {filteredRecipes.map((recipe: Recipe): ReactElement => (
            <RecipeLibraryCard
              key={recipe.id}
              recipe={recipe}
              collections={collections}
              viewMode={viewMode}
              isSelected={selectedIds.has(recipe.id)}
              isMultiSelectMode={isMultiSelectMode}
              onSelect={(): void => onSelectRecipe(recipe.id)}
              onToggleSelect={(): void => toggleSelectRecipe(recipe.id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        data-testid="library.mobile_fab_btn"
        className={styles.mobileFab}
        onClick={onNewRecipe}
        aria-label="Create new recipe"
      >
        <PlusIcon width={24} height={24} />
      </button>

      {isMultiSelectMode && (
        <div className={styles.multiSelectBar}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontWeight: 600, fontSize: "0.875rem" }}>{selectedIds.size} selected</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="library.select_all_btn"
              onClick={(): void =>
                setSelectedIds(
                  selectedIds.size === filteredRecipes.length
                    ? new Set()
                    : new Set(filteredRecipes.map((r: Recipe): string => r.id))
                )
              }
            >
              {selectedIds.size === filteredRecipes.length ? "Deselect All" : "Select All"}
            </Button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {collections.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="library.batch_folder_btn"
                icon={<FolderIcon width={14} height={14} />}
                onClick={(): void => setShowBatchFolderModal(true)}
                disabled={selectedIds.size === 0}
              >
                Folder
              </Button>
            )}
            <Button
              type="button"
              variant="danger"
              size="sm"
              data-testid="library.batch_delete_btn"
              icon={<TrashIcon width={14} height={14} />}
              onClick={(): void => setShowBatchDeleteConfirm(true)}
              disabled={selectedIds.size === 0}
            >
              Delete
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="library.batch_done_btn"
              onClick={(): void => {
                setSelectedIds(new Set());
                setIsMultiSelectMode(false);
              }}
            >
              Done
            </Button>
          </div>
        </div>
      )}

      <LibraryModals
        showFilterModal={showFilterModal}
        onCloseFilterModal={(): void => setShowFilterModal(false)}
        sortBy={sortBy}
        onSortChange={setSortBy}
        selectedCourse={selectedCourse}
        onCourseChange={setSelectedCourse}
        coursesList={coursesList}
        minRating={minRating}
        onMinRatingChange={setMinRating}
        maxMinutes={maxMinutes}
        onMaxMinutesChange={setMaxMinutes}
        onlyHasPhoto={onlyHasPhoto}
        onOnlyHasPhotoChange={setOnlyHasPhoto}
        onResetFilters={handleResetFilters}
        showFolderModal={showFolderModal}
        onCloseFolderModal={(): void => setShowFolderModal(false)}
        collections={collections}
        recipes={recipes}
        onSaveCollection={onSaveCollection}
        onDeleteCollection={onDeleteCollection}
        onOpenCollection={(colId: string): void => {
          setOnlyFavorites(false);
          onSelectCollection?.(colId);
        }}
        addRecipesTargetCollection={addRecipesTargetCollection}
        onOpenAddRecipesFolder={(colId: string): void => setAddRecipesFolderId(colId)}
        onCloseAddRecipesFolder={(): void => setAddRecipesFolderId(null)}
        onSaveFolderRecipes={onSaveFolderRecipes}
        showBatchFolderModal={showBatchFolderModal}
        onCloseBatchFolderModal={(): void => setShowBatchFolderModal(false)}
        selectedCount={selectedIds.size}
        batchTargetFolderId={batchTargetFolderId}
        onChangeBatchTargetFolderId={setBatchTargetFolderId}
        onAssignBatchFolder={(): void => {
          if (selectedIds.size === 0 || !batchTargetFolderId) return;
          onBatchAssignCollection?.(Array.from(selectedIds), batchTargetFolderId);
          setBatchTargetFolderId("");
          setShowBatchFolderModal(false);
          setSelectedIds(new Set());
          setIsMultiSelectMode(false);
        }}
        showBatchDeleteConfirm={showBatchDeleteConfirm}
        onConfirmBatchDelete={(): void => {
          if (selectedIds.size === 0) return;
          onBatchDelete?.(Array.from(selectedIds));
          setSelectedIds(new Set());
          setIsMultiSelectMode(false);
          setShowBatchDeleteConfirm(false);
        }}
        onCancelBatchDelete={(): void => setShowBatchDeleteConfirm(false)}
      />
    </div>
  );
};
