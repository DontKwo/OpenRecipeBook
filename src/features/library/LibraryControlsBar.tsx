import { useRef, type ChangeEvent, type FC, type ReactElement } from "react";
import type { Collection } from "../../domain/recipe/types";
import {
  SearchIcon,
  PlusIcon,
  HeartIcon,
  GridIcon,
  CompactGridIcon,
  ListIcon,
  FilterIcon,
  MoreIcon,
  FolderIcon,
  PrinterIcon,
  UploadIcon,
  ChefHatIcon,
  XIcon
} from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { Chip } from "../../ui/Chip";
import { Menu } from "../../ui/Menu";
import { IconCrossfade, RubberBandScroll } from "../../ui/MotionPrimitives";
import { TOOLTIPS } from "../../config/tooltips";
import styles from "./RecipeLibrary.module.css";

interface LibraryControlsBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activeFilterCount: number;
  onOpenFilterModal: () => void;
  onSurpriseMe: () => void;
  viewMode: "list" | "expanded" | "grid";
  onChangeViewMode: (mode: "list" | "expanded" | "grid") => void;
  isMultiSelectMode: boolean;
  onToggleMultiSelect: () => void;
  onOpenCookbookBuilder?: () => void;
  onImportFile: () => void;
  onOpenFolderModal: () => void;
  collections: Collection[];
  activeCollectionId?: string | null;
  onlyFavorites: boolean;
  onSelectAllRecipes: () => void;
  onToggleFavorites: () => void;
  onToggleCollectionChip: (collectionId: string) => void;
}

export const LibraryControlsBar: FC<LibraryControlsBarProps> = ({
  searchQuery,
  onSearchChange,
  activeFilterCount,
  onOpenFilterModal,
  onSurpriseMe,
  viewMode,
  onChangeViewMode,
  isMultiSelectMode,
  onToggleMultiSelect,
  onOpenCookbookBuilder,
  onImportFile,
  onOpenFolderModal,
  collections,
  activeCollectionId,
  onlyFavorites,
  onSelectAllRecipes,
  onToggleFavorites,
  onToggleCollectionChip
}): ReactElement => {
  const searchInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={styles.controlsHeader}>
      <div className={styles.row1}>
        <div
          role="presentation"
          data-testid="library.search_box"
          className={styles.searchBox}
          onClick={(): void => searchInputRef.current?.focus()}
          onKeyDown={(e): void => {
            if (e.key === "Enter") searchInputRef.current?.focus();
          }}
        >
          <SearchIcon width={18} height={18} style={{ color: "var(--muted)", flexShrink: 0 }} />
          <input
            ref={searchInputRef}
            type="search"
            data-testid="library.search_input"
            value={searchQuery}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => onSearchChange(e.target.value)}
            placeholder="Search recipes..."
            className={styles.searchInput}
            aria-label="Search recipes"
          />
          {searchQuery && (
            <IconButton
              variant="ghost"
              size="sm"
              data-testid="library.clear_search_btn"
              icon={<XIcon width={14} height={14} />}
              aria-label="Clear search"
              onClick={(e): void => {
                e.stopPropagation();
                onSearchChange("");
                searchInputRef.current?.focus();
              }}
            />
          )}
        </div>

        <div className={styles.toolbarActions}>
          <div className={styles.toolbarGroup}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="library.filters_btn"
              icon={<FilterIcon width={15} height={15} />}
              onClick={onOpenFilterModal}
              aria-label="Filters"
            >
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="library.surprise_btn"
              className={styles.surpriseButton}
              aria-label="Surprise me"
              icon={<ChefHatIcon width={15} height={15} />}
              onClick={onSurpriseMe}
              title={TOOLTIPS.surpriseMe}
            >
              Surprise Me
            </Button>
          </div>

          <div className={styles.toolbarGroup}>
            <SegmentedControl
              className={styles.viewToggle}
              name="Recipe layout view"
              options={[
                { value: "list", icon: <ListIcon width={16} height={16} />, label: "List", ariaLabel: "List view" },
                {
                  value: "expanded",
                  icon: <CompactGridIcon width={16} height={16} />,
                  label: "Expanded",
                  ariaLabel: "Expanded list view"
                },
                { value: "grid", icon: <GridIcon width={16} height={16} />, label: "Grid", ariaLabel: "Grid view" }
              ]}
              value={viewMode}
              onChange={(val: string): void => onChangeViewMode(val as "list" | "expanded" | "grid")}
              size="sm"
            />

            <Menu
              trigger={
                <IconButton
                  variant="ghost"
                  size="sm"
                  icon={<MoreIcon width={18} height={18} />}
                  aria-label="More options"
                />
              }
              items={[
                ...(onOpenCookbookBuilder
                  ? [
                      {
                        id: "print",
                        icon: <PrinterIcon width={16} height={16} />,
                        label: "Print / Export Cookbook",
                        onClick: onOpenCookbookBuilder
                      }
                    ]
                  : []),
                {
                  id: "select",
                  icon: <ListIcon width={16} height={16} />,
                  label: isMultiSelectMode ? "Exit Select Mode" : "Select Multiple Recipes",
                  onClick: onToggleMultiSelect
                },
                {
                  id: "import",
                  icon: <UploadIcon width={16} height={16} />,
                  label: "Import Recipes",
                  onClick: onImportFile
                },
                {
                  id: "folders",
                  icon: <FolderIcon width={16} height={16} />,
                  label: "Manage Folders",
                  onClick: onOpenFolderModal
                }
              ]}
            />
          </div>
        </div>
      </div>

      <RubberBandScroll className={styles.row2}>
        <Chip
          label="All Recipes"
          selected={!activeCollectionId && !onlyFavorites}
          onClick={onSelectAllRecipes}
        />
        <Chip
          icon={<IconCrossfade activeKey={onlyFavorites ? "fav-on" : "fav-off"}><HeartIcon fill={onlyFavorites ? "currentColor" : "none"} width={14} height={14} /></IconCrossfade>}
          label="Favorites"
          selected={onlyFavorites}
          onClick={onToggleFavorites}
        />
        {collections.map((col: Collection): ReactElement => (
          <Chip
            key={col.id}
            icon={<FolderIcon width={14} height={14} />}
            label={col.name}
            selected={activeCollectionId === col.id}
            onClick={(): void => onToggleCollectionChip(col.id)}
          />
        ))}
        <Chip
          icon={<PlusIcon width={14} height={14} />}
          label="Folder"
          onClick={onOpenFolderModal}
        />
      </RubberBandScroll>
    </div>
  );
};
