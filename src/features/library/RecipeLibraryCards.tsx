import { useState, type FC, type ReactElement, type MouseEvent, type KeyboardEvent } from "react";
import type { Recipe, Collection } from "../../domain/recipe/types";
import { getCoursePlaceholder } from "../../domain/recipe/placeholders";
import { formatTimeMinutes } from "../../domain/recipe/normalize";
import { resolvePhotoUrl } from "../../domain/recipe/photoPipeline";
import { HeartIcon, StarIcon, ClockIcon, FolderIcon, BookOpenIcon } from "../../ui/icons";
import { IconButton } from "../../ui/Button";
import styles from "./RecipeLibrary.module.css";

interface RecipeCardItemProps {
  recipe: Recipe;
  collections: Collection[];
  viewMode: "list" | "expanded" | "grid";
  isSelected: boolean;
  isMultiSelectMode: boolean;
  onSelect: () => void;
  onToggleSelect: () => void;
  onToggleFavorite: (recipeId: string) => void;
}

interface RecipeThumbProps {
  recipe: Recipe;
  className: string;
  iconSize: number;
}

const RecipeThumbnail: FC<RecipeThumbProps> = ({ recipe, className, iconSize }): ReactElement => {
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const placeholder = getCoursePlaceholder(recipe.courses?.[0]);
  const photoUrl = recipe.photoIds?.[0] ? resolvePhotoUrl(recipe.photoIds[0]) : "";

  if (photoUrl && failedPhoto !== photoUrl) {
    return (
      <img
        src={photoUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className={className}
        onError={(): void => setFailedPhoto(photoUrl)}
      />
    );
  }
  return (
    <div className={className} style={{ background: placeholder.gradient }}>
      <BookOpenIcon width={iconSize} height={iconSize} />
    </div>
  );
};

interface MetaRowProps {
  recipe: Recipe;
  totalMinutes: number;
  showServings?: boolean;
}

const RecipeMetaRow: FC<MetaRowProps> = ({ recipe, totalMinutes, showServings }): ReactElement => (
  <div className={styles.cardMeta} style={showServings ? { marginTop: "var(--px-4)" } : undefined}>
    {recipe.rating ? (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "var(--accent)" }}>
        <StarIcon fill="currentColor" width={13} height={13} />
        {recipe.rating}
      </span>
    ) : null}
    {totalMinutes > 0 && (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
        <ClockIcon width={13} height={13} />
        {formatTimeMinutes(totalMinutes)}
      </span>
    )}
    {showServings && recipe.servings && (
      <span>
        {recipe.servings} {recipe.servingsLabel || "servings"}
      </span>
    )}
    {recipe.courses?.[0] && <span>{recipe.courses[0]}</span>}
  </div>
);

interface FavoriteBtnProps {
  recipe: Recipe;
  onToggleFavorite: (recipeId: string) => void;
}

const FavoriteButton: FC<FavoriteBtnProps> = ({ recipe, onToggleFavorite }): ReactElement => (
  <IconButton
    variant="ghost"
    size="sm"
    icon={<HeartIcon fill={recipe.favorite ? "var(--danger)" : "none"} width={16} height={16} />}
    style={{ color: recipe.favorite ? "var(--danger)" : "var(--muted)" }}
    aria-label={recipe.favorite ? `Remove ${recipe.title} from favorites` : `Add ${recipe.title} to favorites`}
    aria-pressed={Boolean(recipe.favorite)}
    onClick={(e: MouseEvent): void => {
      e.stopPropagation();
      onToggleFavorite(recipe.id);
    }}
  />
);

export const RecipeLibraryCard: FC<RecipeCardItemProps> = ({
  recipe,
  collections,
  viewMode,
  isSelected,
  isMultiSelectMode,
  onSelect,
  onToggleSelect,
  onToggleFavorite
}): ReactElement => {
  const totalMinutes = recipe.totalMinutes || (recipe.prepMinutes || 0) + (recipe.cookMinutes || 0);
  const hasAssignedFolders = Boolean(recipe.collectionIds && recipe.collectionIds.length > 0);
  const handleActivate = (): void => {
    if (isMultiSelectMode) onToggleSelect();
    else onSelect();
  };
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      handleActivate();
    }
  };

  if (viewMode === "list") {
    return (
      <div
        role="button"
        tabIndex={0}
        data-testid="library.recipe_list_item"
        data-recipe-id={recipe.id}
        className={`${styles.listItem} ${isSelected ? styles.cardSelected : ""}`}
        onClick={handleActivate}
        onKeyDown={handleKeyDown}
      >
        {isMultiSelectMode && (
          <input
            type="checkbox"
            data-testid="library.list_select_checkbox"
            aria-label={`Select ${recipe.title}`}
            checked={isSelected}
            onChange={onToggleSelect}
            onClick={(e: MouseEvent): void => e.stopPropagation()}
            style={{ width: 18, height: 18, cursor: "pointer" }}
          />
        )}
        <RecipeThumbnail recipe={recipe} className={styles.listThumbnail} iconSize={22} />
        <div className={styles.listBody}>
          <h3 className={styles.cardTitle}>{recipe.title}</h3>
          <RecipeMetaRow recipe={recipe} totalMinutes={totalMinutes} />
        </div>
        <FavoriteButton recipe={recipe} onToggleFavorite={onToggleFavorite} />
      </div>
    );
  }

  if (viewMode === "expanded") {
    return (
      <div
        role="button"
        tabIndex={0}
        data-testid="library.recipe_expanded_item"
        data-recipe-id={recipe.id}
        className={`${styles.expandedItem} ${isSelected ? styles.cardSelected : ""}`}
        onClick={handleActivate}
        onKeyDown={handleKeyDown}
      >
        {isMultiSelectMode && (
          <div style={{ display: "flex", alignItems: "center", padding: "0 var(--space-2)" }}>
            <input
              type="checkbox"
              data-testid="library.expanded_select_checkbox"
              aria-label={`Select ${recipe.title}`}
              checked={isSelected}
              onChange={onToggleSelect}
              onClick={(e: MouseEvent): void => e.stopPropagation()}
              style={{ width: 18, height: 18, cursor: "pointer" }}
            />
          </div>
        )}
        <RecipeThumbnail recipe={recipe} className={styles.expandedThumbnail} iconSize={36} />
        <div className={styles.expandedBody}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h3 className={styles.cardTitle}>{recipe.title}</h3>
            <FavoriteButton recipe={recipe} onToggleFavorite={onToggleFavorite} />
          </div>
          {recipe.description && <p className={styles.expandedDescription}>{recipe.description}</p>}
          <RecipeMetaRow recipe={recipe} totalMinutes={totalMinutes} showServings />
          {hasAssignedFolders && (
            <div className={styles.cardTags} style={{ marginTop: "var(--px-4)" }}>
              {recipe.collectionIds?.map((colId: string): ReactElement | null => {
                const col = collections.find((c: Collection): boolean => c.id === colId);
                return col ? (
                  <span key={col.id} className={styles.tagBadge}>
                    <FolderIcon width={11} height={11} />
                    {col.name}
                  </span>
                ) : null;
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      data-testid="library.recipe_card"
      data-recipe-id={recipe.id}
      className={`${styles.card} ${isSelected ? styles.cardSelected : ""}`}
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
    >
      <RecipeThumbnail recipe={recipe} className={styles.cardThumbnail} iconSize={44} />
      <div className={styles.cardBody}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
          <h3 className={styles.cardTitle}>{recipe.title}</h3>
          <FavoriteButton recipe={recipe} onToggleFavorite={onToggleFavorite} />
        </div>
        <RecipeMetaRow recipe={recipe} totalMinutes={totalMinutes} />
        {hasAssignedFolders && (
          <div className={styles.cardFolders}>
            {recipe.collectionIds?.map((colId: string): ReactElement | null => {
              const col = collections.find((c: Collection): boolean => c.id === colId);
              return col ? (
                <span key={colId} className={styles.cardFolderBadge}>
                  <FolderIcon width={11} height={11} />
                  {col.name}
                </span>
              ) : null;
            })}
          </div>
        )}
      </div>
    </div>
  );
};
