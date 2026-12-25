import type { ChangeEvent, FC, ReactElement } from "react";
import type { Collection, Recipe } from "../../domain/recipe/types";
import { ChevronDown, ChevronUp, StarIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import styles from "./CookbookBuilderModal.module.css";

interface CookbookOptionsPaneProps {
  outputFormat: "pdf" | "print" | "html" | "md" | "txt";
  onChangeOutputFormat: (fmt: "pdf" | "print" | "html" | "md" | "txt") => void;
  formatOptions: Array<{ id: "pdf" | "print" | "html" | "md" | "txt"; label: string }>;
  singleMode: boolean;
  onExpandToCookbook: () => void;
  mobileHidden: boolean;
  recipes: Recipe[];
  collections: Collection[];
  activeFolderId: string;
  onFolderChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  selectedCount: number;
  onSortAlphabetical: () => void;
  onSortCourse: () => void;
  onSortByRating: () => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  searchFilter: string;
  onChangeSearchFilter: (v: string) => void;
  visibleRecipeIds: string[];
  orderedRecipeIds: string[];
  selectedIds: Set<string>;
  onToggleRecipe: (id: string) => void;
  onMoveRecipe: (index: number, direction: "up" | "down") => void;
  bookTitle: string;
  onChangeBookTitle: (v: string) => void;
  bookSubtitle: string;
  onChangeBookSubtitle: (v: string) => void;
  bookAuthor: string;
  onChangeBookAuthor: (v: string) => void;
  includeCover: boolean;
  onChangeIncludeCover: (v: boolean) => void;
  includeToc: boolean;
  onChangeIncludeToc: (v: boolean) => void;
  includePhotos: boolean;
  onChangeIncludePhotos: (v: boolean) => void;
  includeNotes: boolean;
  onChangeIncludeNotes: (v: boolean) => void;
  includeRatings: boolean;
  onChangeIncludeRatings: (v: boolean) => void;
  includeNutrition: boolean;
  onChangeIncludeNutrition: (v: boolean) => void;
  twoColumnLayout: boolean;
  onChangeTwoColumnLayout: (v: boolean) => void;
  pageBreakAfterRecipe: boolean;
  onChangePageBreakAfterRecipe: (v: boolean) => void;
  fontSize: "compact" | "standard" | "large";
  onChangeFontSize: (v: "compact" | "standard" | "large") => void;
}

export const CookbookOptionsPane: FC<CookbookOptionsPaneProps> = ({
  outputFormat,
  onChangeOutputFormat,
  formatOptions,
  singleMode,
  onExpandToCookbook,
  mobileHidden,
  recipes,
  collections,
  activeFolderId,
  onFolderChange,
  selectedCount,
  onSortAlphabetical,
  onSortCourse,
  onSortByRating,
  onSelectAll,
  onSelectNone,
  searchFilter,
  onChangeSearchFilter,
  visibleRecipeIds,
  orderedRecipeIds,
  selectedIds,
  onToggleRecipe,
  onMoveRecipe,
  bookTitle,
  onChangeBookTitle,
  bookSubtitle,
  onChangeBookSubtitle,
  bookAuthor,
  onChangeBookAuthor,
  includeCover,
  onChangeIncludeCover,
  includeToc,
  onChangeIncludeToc,
  includePhotos,
  onChangeIncludePhotos,
  includeNotes,
  onChangeIncludeNotes,
  includeRatings,
  onChangeIncludeRatings,
  includeNutrition,
  onChangeIncludeNutrition,
  twoColumnLayout,
  onChangeTwoColumnLayout,
  pageBreakAfterRecipe,
  onChangePageBreakAfterRecipe,
  fontSize,
  onChangeFontSize
}): ReactElement => (
  <aside
    data-testid="print-studio-options-pane"
    className={`${styles.optionsPane} ${mobileHidden ? styles.paneHiddenMobile : ""}`.trim()}
  >
    <div>
      <label htmlFor="print_studio.format_select" className={styles.sectionLabel}>
        Output Format (Preview Target)
      </label>
      <select
        id="print_studio.format_select"
        data-testid="print_studio.format_select"
        value={outputFormat}
        onChange={(e): void => onChangeOutputFormat(e.target.value as "pdf" | "print" | "html" | "md" | "txt")}
        className={styles.fieldInput}
      >
        {formatOptions.map((fmt) => (
          <option key={fmt.id} value={fmt.id}>
            {fmt.label}
          </option>
        ))}
      </select>
    </div>

    {singleMode && (
      <div>
        <Button type="button" variant="secondary" size="sm" data-testid="print_studio.expand_cookbook_btn" onClick={onExpandToCookbook}>
          Build Multi-Recipe Cookbook Instead
        </Button>
      </div>
    )}

    {!singleMode && (
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <div>
          <label htmlFor="print_studio.folder_select" className={styles.sectionLabel}>
            Folder / Source
          </label>
          <select
            id="print_studio.folder_select"
            data-testid="print_studio.folder_select"
            value={activeFolderId}
            onChange={onFolderChange}
            className={styles.fieldInput}
          >
            <option value="all">All Recipes ({recipes.length})</option>
            {collections.map((col) => {
              const count = recipes.filter((r) => r.collectionIds?.includes(col.id)).length;
              return (
                <option key={col.id} value={col.id}>
                  {col.name} ({count} recipes)
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
            <span className={styles.sectionLabel} style={{ margin: 0 }}>
              Recipe Order ({selectedCount})
            </span>
            <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
              <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_az" onClick={onSortAlphabetical}>A-Z</Button>
              <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_course" onClick={onSortCourse}>Course</Button>
              <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_rating" onClick={onSortByRating}>Rating</Button>
              <Button type="button" variant="ghost" size="sm" data-testid="print_studio.select_all" onClick={onSelectAll}>All</Button>
              <Button type="button" variant="ghost" size="sm" data-testid="print_studio.select_none" onClick={onSelectNone}>None</Button>
            </div>
          </div>

          <input
            type="text"
            data-testid="print_studio.search_input"
            aria-label="Filter recipes in cookbook"
            placeholder="Filter recipes..."
            value={searchFilter}
            onChange={(e): void => onChangeSearchFilter(e.target.value)}
            className={styles.fieldInput}
            style={{ marginBottom: 6 }}
          />

          <div className={styles.recipeOrderList}>
            {visibleRecipeIds.map((rId) => {
              const r = recipes.find((item) => item.id === rId);
              if (!r) return null;
              const isChecked = selectedIds.has(rId);
              const realIdx = orderedRecipeIds.indexOf(rId);
              return (
                <div
                  key={rId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "var(--px-4) var(--px-6)",
                    borderRadius: "var(--radius-sm)",
                    background: isChecked ? "var(--surface-alt)" : "transparent",
                    fontSize: "0.8125rem"
                  }}
                >
                  <input
                    type="checkbox"
                    data-testid="print_studio.recipe_checkbox"
                    aria-label={`Include ${r.title}`}
                    checked={isChecked}
                    onChange={(): void => onToggleRecipe(rId)}
                  />
                  <span
                    style={{
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      textDecoration: isChecked ? "none" : "line-through",
                      opacity: isChecked ? 1 : 0.5
                    }}
                  >
                    {realIdx + 1}. {r.title}
                  </span>
                  {r.rating > 0 && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: "0.72rem", color: "var(--hex-c77b16)", fontWeight: 700, flexShrink: 0 }}>
                      <StarIcon width={11} height={11} fill="currentColor" />
                      {r.rating}
                    </span>
                  )}
                  <div style={{ display: "flex", gap: 2 }}>
                    <button
                      type="button"
                      data-testid="print_studio.move_up_btn"
                      disabled={realIdx <= 0}
                      onClick={(): void => onMoveRecipe(realIdx, "up")}
                      style={{ background: "none", border: "none", color: "var(--muted)", cursor: realIdx <= 0 ? "default" : "pointer", padding: 2 }}
                      aria-label={`Move ${r.title} up`}
                    >
                      <ChevronUp width={14} height={14} />
                    </button>
                    <button
                      type="button"
                      data-testid="print_studio.move_down_btn"
                      disabled={realIdx < 0 || realIdx >= orderedRecipeIds.length - 1}
                      onClick={(): void => onMoveRecipe(realIdx, "down")}
                      style={{ background: "none", border: "none", color: "var(--muted)", cursor: realIdx >= orderedRecipeIds.length - 1 ? "default" : "pointer", padding: 2 }}
                      aria-label={`Move ${r.title} down`}
                    >
                      <ChevronDown width={14} height={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    )}

    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label htmlFor="print_studio.title_input" className={styles.sectionLabel}>
          {singleMode ? "Document Header" : "Book Title & Author"}
        </label>
        <input
          id="print_studio.title_input"
          data-testid="print_studio.title_input"
          type="text"
          placeholder="Title..."
          value={bookTitle}
          onChange={(e): void => onChangeBookTitle(e.target.value)}
          className={styles.fieldInput}
        />
        {!singleMode && (
          <>
            <input
              type="text"
              data-testid="print_studio.subtitle_input"
              aria-label="Cookbook subtitle"
              placeholder="Subtitle..."
              value={bookSubtitle}
              onChange={(e): void => onChangeBookSubtitle(e.target.value)}
              className={styles.fieldInput}
            />
            <input
              type="text"
              data-testid="print_studio.author_input"
              aria-label="Cookbook author"
              placeholder="Author / Chef name..."
              value={bookAuthor}
              onChange={(e): void => onChangeBookAuthor(e.target.value)}
              className={styles.fieldInput}
            />
          </>
        )}
      </div>

      <div>
        <span className={styles.sectionLabel}>Layout & Content Options</span>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.875rem" }}>
          {!singleMode && (
            <>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input type="checkbox" data-testid="print_studio.opt_cover" checked={includeCover} onChange={(e): void => onChangeIncludeCover(e.target.checked)} />
                Cover Page
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input type="checkbox" data-testid="print_studio.opt_toc" checked={includeToc} onChange={(e): void => onChangeIncludeToc(e.target.checked)} />
                Table of Contents
              </label>
            </>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" data-testid="print_studio.opt_photos" checked={includePhotos} onChange={(e): void => onChangeIncludePhotos(e.target.checked)} />
            Include Recipe Photos
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" data-testid="print_studio.opt_notes" checked={includeNotes} onChange={(e): void => onChangeIncludeNotes(e.target.checked)} />
            Include Cook&apos;s Notes
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" data-testid="print_studio.opt_ratings" checked={includeRatings} onChange={(e): void => onChangeIncludeRatings(e.target.checked)} />
            Show Recipe Ratings
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" data-testid="print_studio.opt_nutrition" checked={includeNutrition} onChange={(e): void => onChangeIncludeNutrition(e.target.checked)} />
            Nutrition Appendix (Linked)
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" data-testid="print_studio.opt_two_col" checked={twoColumnLayout} onChange={(e): void => onChangeTwoColumnLayout(e.target.checked)} />
            2-Column Layout
          </label>
          {!singleMode && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
              <input type="checkbox" data-testid="print_studio.opt_page_break" checked={pageBreakAfterRecipe} onChange={(e): void => onChangePageBreakAfterRecipe(e.target.checked)} />
              Start Each Recipe on Fresh Page
            </label>
          )}

          <div>
            <label htmlFor="print_studio.font_size_select" style={{ display: "block", fontSize: "0.75rem", color: "var(--muted)", marginBottom: 4 }}>
              Typography Size
            </label>
            <select
              id="print_studio.font_size_select"
              data-testid="print_studio.font_size_select"
              value={fontSize}
              onChange={(e): void => onChangeFontSize(e.target.value as "compact" | "standard" | "large")}
              className={styles.fieldInput}
            >
              <option value="standard">Standard Print (11pt)</option>
              <option value="large">Large Print / Accessible (13pt)</option>
              <option value="compact">Compact / Paper Saver (9.5pt)</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  </aside>
);
