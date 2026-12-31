import { useState, useMemo, type FC, type ReactElement, type ChangeEvent, type MouseEvent } from "react";
import type { Recipe, Collection, DictionaryIngredient, CookLogEntry } from "../../domain/recipe/types";
import { scaleRecipeServings } from "../../domain/scaling/scaler";
import { formatTimeMinutes } from "../../domain/recipe/normalize";
import { appendRecipeNote } from "../../domain/recipe/recipeModifier";
import { calculateRecipeNutrition } from "../../domain/nutrition/nutritionCalculator";
import { getRecipePortions } from "../../domain/recipe/portions";
import { BUILT_IN_INGREDIENTS } from "../../data/defaultIngredients";
import { parseScaleMultiplier } from "../../domain/scaling/formatQuantity";
import { convertIngredientUnit } from "../../domain/scaling/universalConverter";
import { parseIngredient } from "../../domain/scaling/parseIngredient";
import { printRecipeDocument } from "../../domain/export/printRecipe";
import { exportRecipeToPlainText } from "../../domain/export/interopExport";
import { TOOLTIPS } from "../../config/tooltips";
import {
  ArrowLeft, EditIcon, HeartIcon, MoreIcon, ChefHatIcon, ClockIcon, StarIcon, FolderIcon,
  ShoppingCartIcon, CalendarIcon, LinkIcon, PrinterIcon, CopyIcon, ConvertIcon,
  HistoryIcon, DownloadIcon, TrashIcon, CheckIcon, BookOpenIcon
} from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { Menu, type MenuItem } from "../../ui/Menu";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { useToast } from "../../ui/Toast";
import { RichText } from "../../ui/RichText";
import { RecipePhoto } from "./RecipePhoto";
import type { RecipeDisplayPreferences } from "./recipeDisplayPreferences";
import { QuickUnitConverterModal } from "./QuickUnitConverterModal";
import { RecipeHistoryModal } from "./RecipeHistoryModal";
import { FolderAssignmentModal } from "./FolderAssignmentModal";
import { AddToMealPlanModal } from "./AddToMealPlanModal";
import { RecipeIngredientsColumn } from "./RecipeIngredientsColumn";
import { RecipeBottomSections, RecipeDirectionsColumn } from "./RecipeDirectionsAndNotes";
import styles from "./RecipeView.module.css";

export interface RecipeViewProps {
  recipe: Recipe;
  display: RecipeDisplayPreferences;
  collections: Collection[];
  userIngredients: DictionaryIngredient[];
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onExport: () => void;
  onToggleFavorite: () => void;
  onOpenCookMode: (multiplier?: number) => void;
  onAddToShoppingList: (multiplier: number) => void;
  onPrintRecipe?: (recipeId: string) => void;
  onUpdateRecipe: (updatedRecipe: Recipe) => Promise<void>;
  onDuplicateRecipe: (clonedRecipe: Recipe) => Promise<void>;
  onSaveCollection: (collection: Collection) => Promise<void>;
}

export const RecipeView: FC<RecipeViewProps> = ({
  recipe,
  display,
  collections,
  userIngredients,
  onBack,
  onEdit,
  onDelete,
  onExport,
  onToggleFavorite,
  onOpenCookMode,
  onAddToShoppingList,
  onPrintRecipe,
  onUpdateRecipe,
  onDuplicateRecipe,
  onSaveCollection
}): ReactElement => {
  const { showToast } = useToast();
  const [multiplier, setMultiplier] = useState<number>(1);
  const [scaleInputText, setScaleInputText] = useState<string>("1x");
  const [unitSystem, setUnitSystem] = useState<"US" | "Metric">("US");
  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [inlineConvertedUnits, setInlineConvertedUnits] = useState<Record<string, { formatted: string; unit: string }>>({});
  const [openUnitSelectorKey, setOpenUnitSelectorKey] = useState<string | null>(null);
  const [openSubstitutionsKey, setOpenSubstitutionsKey] = useState<string | null>(null);
  const [appliedSubstitutions, setAppliedSubstitutions] = useState<Record<string, string>>({});
  const [newNoteInput, setNewNoteInput] = useState<string>("");
  const [showLogModal, setShowLogModal] = useState<boolean>(false);
  const [logNotes, setLogNotes] = useState<string>("");
  const [logRating, setLogRating] = useState<number>(5);
  const [showFolderModal, setShowFolderModal] = useState<boolean>(false);
  const [showMealPlanModal, setShowMealPlanModal] = useState<boolean>(false);
  const [showUnitConverterModal, setShowUnitConverterModal] = useState<boolean>(false);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const [ingredientsCollapsed, setIngredientsCollapsed] = useState<boolean>(false);
  const [nutritionCollapsed, setNutritionCollapsed] = useState<boolean>(false);

  const scaledRecipe = useMemo(() => scaleRecipeServings(recipe, multiplier), [recipe, multiplier]);
  const combinedDictionary = useMemo(() => [...BUILT_IN_INGREDIENTS, ...userIngredients], [userIngredients]);
  const nutritionEstimate = useMemo(
    () => display.showNutrition ? calculateRecipeNutrition(recipe, multiplier, combinedDictionary) : null,
    [recipe, multiplier, combinedDictionary, display.showNutrition]
  );
  const portions = getRecipePortions(recipe, multiplier);
  const assignedFolders = useMemo(
    () => (recipe.collectionIds ? collections.filter((c) => recipe.collectionIds?.includes(c.id)) : []),
    [collections, recipe.collectionIds]
  );

  const handleApplyInlineUnitConvert = (key: string, line: string, targetUnit: string): void => {
    const parsed = parseIngredient(line).ingredient;
    if (!parsed?.quantity) return;
    const numValue = parsed.quantity.kind === "single" ? parsed.quantity.value : parsed.quantity.min;
    if (numValue === undefined || isNaN(numValue)) return;
    const res = convertIngredientUnit(numValue, parsed.unit || "unit", targetUnit, parsed.name, undefined, combinedDictionary);
    if (res.success) {
      setInlineConvertedUnits((prev) => ({ ...prev, [key]: { formatted: res.formattedAmount, unit: targetUnit } }));
      setOpenUnitSelectorKey(null);
    }
  };

  const handleRejectSubstitution = (ingKey: string, ingRaw: string, subName: string): void => {
    const currentDisallowed = { ...(recipe.disallowedSubstitutions || {}) };
    const existing = currentDisallowed[ingKey] || currentDisallowed[ingRaw.toLowerCase()] || [];
    if (!existing.includes(subName)) {
      currentDisallowed[ingKey] = [...existing, subName];
      void onUpdateRecipe({ ...recipe, disallowedSubstitutions: currentDisallowed });
      showToast(`Disallowed "${subName}" for this recipe`);
    }
  };

  const handleRestoreSubstitutions = (ingKey: string, ingRaw: string): void => {
    const currentDisallowed = { ...(recipe.disallowedSubstitutions || {}) };
    delete currentDisallowed[ingKey];
    delete currentDisallowed[ingRaw.toLowerCase()];
    void onUpdateRecipe({ ...recipe, disallowedSubstitutions: currentDisallowed });
    showToast(`Restored substitutions for "${ingRaw}"`);
  };

  const menuItems: MenuItem[] = [
    { id: "add-shopping", label: "Add to shopping list", icon: <ShoppingCartIcon width={18} height={18} />, onClick: (): void => onAddToShoppingList(multiplier) },
    { id: "add-meal-plan", label: "Add to meal plan", icon: <CalendarIcon width={18} height={18} />, onClick: (): void => setShowMealPlanModal(true) },
    { id: "manage-folders", label: "Folders", icon: <FolderIcon width={18} height={18} />, onClick: (): void => setShowFolderModal(true) },
    {
      id: "share-recipe",
      label: "Share recipe text",
      icon: <LinkIcon width={18} height={18} />,
      onClick: (): void => {
        void (async (): Promise<void> => {
          const text = exportRecipeToPlainText({ ...scaledRecipe, notes: undefined });
          try {
            if (navigator.share) await navigator.share({ title: recipe.title, text });
            else {
              await navigator.clipboard.writeText(text);
              showToast("Recipe copied to clipboard");
            }
          } catch (error: unknown) {
            if (!(error instanceof DOMException && error.name === "AbortError")) showToast("Could not share the recipe.");
          }
        })();
      }
    },
    {
      id: "print-recipe",
      label: "Print & PDF Preview",
      icon: <PrinterIcon width={18} height={18} />,
      onClick: (): void => {
        if (onPrintRecipe) onPrintRecipe(recipe.id);
        else printRecipeDocument(recipe);
      }
    },
    {
      id: "duplicate-recipe",
      label: "Duplicate",
      icon: <CopyIcon width={18} height={18} />,
      onClick: (): void => {
        void onDuplicateRecipe({
          ...recipe,
          id: `recipe-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          title: `${recipe.title} (Copy)`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }
    },
    { id: "unit-converter", label: "Unit converter", icon: <ConvertIcon width={18} height={18} />, onClick: (): void => setShowUnitConverterModal(true) },
    { id: "version-history", label: "Version history", icon: <HistoryIcon width={18} height={18} />, onClick: (): void => setShowHistoryModal(true) },
    { id: "export-recipe", label: "Export JSON", icon: <DownloadIcon width={18} height={18} />, onClick: onExport },
    { id: "delete-recipe", label: "Delete recipe", icon: <TrashIcon width={18} height={18} />, danger: true, dividerBefore: true, onClick: (): void => setShowDeleteConfirm(true) }
  ];

  const totalTimeDisplay = formatTimeMinutes(recipe.totalMinutes || (recipe.prepMinutes || 0) + (recipe.cookMinutes || 0));
  const jumpToSection = (event: MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault();
    const target = document.getElementById(event.currentTarget.hash.slice(1));
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  };

  return (
    <div className={styles.viewContainer}>
      <header className={styles.topBar}>
        <IconButton variant="ghost" icon={<ArrowLeft width={20} height={20} />} aria-label="Back to Recipes" onClick={onBack} />
        <div className={styles.topBarTitle}>{recipe.title}</div>
        <div className={styles.topBarActions}>
          <div className={styles.desktopCookCta}>
            <Button type="button" variant="primary" size="sm" data-testid="recipe_view.desktop_cook_btn" icon={<ChefHatIcon width={16} height={16} />} onClick={(): void => onOpenCookMode(multiplier)}>
              Cook Mode
            </Button>
          </div>
          <IconButton variant="ghost" icon={<EditIcon width={18} height={18} />} aria-label="Edit recipe" onClick={onEdit} />
          <IconButton
            variant="ghost"
            icon={<HeartIcon width={20} height={20} fill={recipe.favorite ? "var(--accent)" : "none"} style={{ color: recipe.favorite ? "var(--accent)" : "var(--muted)" }} />}
            aria-label={recipe.favorite ? "Favorited" : "Favorite"}
            onClick={onToggleFavorite}
          />
          <Menu trigger={<IconButton variant="ghost" icon={<MoreIcon width={20} height={20} />} aria-label="More options" />} items={menuItems} />
        </div>
      </header>

      <div className={styles.recipeIntro}>
        {display.showPhoto && Boolean(recipe.photoIds?.length) && (
          <RecipePhoto photoIds={recipe.photoIds} title={recipe.title} />
        )}
        <div className={styles.recipeHeading}>
          <h1 className={styles.heroTitle}>{recipe.title}</h1>
          {recipe.description && <div className={styles.description}><RichText text={recipe.description} /></div>}
          <div className={styles.heroTags}>
            {assignedFolders.map((col: Collection): ReactElement => (
              <span key={col.id} className={styles.folderBadge}><FolderIcon width={14} height={14} />{col.name}</span>
            ))}
            {recipe.courses?.map((course: string): ReactElement => (
              <span key={course} className={styles.tagBadge}>{course}</span>
            ))}
          </div>
        </div>
        <div className={styles.metaRow}>
          {recipe.prepMinutes !== undefined && recipe.prepMinutes > 0 && (
            <div className={styles.metaItem}><span>Prep</span><strong>{formatTimeMinutes(recipe.prepMinutes)}</strong></div>
          )}
          {recipe.cookMinutes !== undefined && recipe.cookMinutes > 0 && (
            <div className={styles.metaItem}><span>Cook</span><strong>{formatTimeMinutes(recipe.cookMinutes)}</strong></div>
          )}
          {totalTimeDisplay && totalTimeDisplay !== formatTimeMinutes(recipe.prepMinutes) && totalTimeDisplay !== formatTimeMinutes(recipe.cookMinutes) && (
            <div className={styles.metaItem}><span>Total</span><strong>{totalTimeDisplay}</strong></div>
          )}
          <div className={styles.metaItem}>
            <span>Makes</span>
            <strong>{portions.yieldLabel}</strong>
          </div>
          <div className={styles.metaItem}>
            <span>Serving size</span>
            <strong>{portions.servingSize}</strong>
          </div>
          {recipe.rating !== undefined && recipe.rating > 0 && (
            <div className={styles.metaItem} style={{ color: "var(--accent)" }}>
              <span>Rating</span><strong>{recipe.rating}/5</strong>
            </div>
          )}
        </div>

        <nav className={styles.recipeSections} aria-label="On this recipe">
          <a href="#recipe-ingredients" data-testid="recipe_view.jump_ingredients_link" onClick={(event: MouseEvent<HTMLAnchorElement>): void => {
            setIngredientsCollapsed(false);
            jumpToSection(event);
          }}>Ingredients</a>
          <a href="#recipe-directions" data-testid="recipe_view.jump_directions_link" onClick={jumpToSection}>Directions</a>
          {display.showNutrition && (
            <a href="#recipe-nutrition" data-testid="recipe_view.jump_nutrition_link" onClick={(event: MouseEvent<HTMLAnchorElement>): void => {
              setNutritionCollapsed(false);
              jumpToSection(event);
            }}>Nutrition</a>
          )}
        </nav>
      </div>

      <details className={styles.mealSlotStrip}>
        <summary data-testid="recipe_view.meal_slots_btn">Meal categories</summary>
        <div className={styles.mealSlotChoices}>
        {(["Breakfast", "Lunch", "Dinner", "Snack"] as const).map((slotName: string): ReactElement => {
          const isSlotActive = recipe.courses?.some((course: string): boolean => course.toLowerCase() === slotName.toLowerCase()) ?? false;
          const icon = slotName === "Breakfast" ? <BookOpenIcon width={13} height={13} /> : slotName === "Lunch" ? <ClockIcon width={13} height={13} /> : slotName === "Dinner" ? <ChefHatIcon width={13} height={13} /> : <StarIcon width={13} height={13} />;
          return (
            <button
              key={slotName}
              type="button"
              data-testid="recipe_view.meal_slot_chip"
              aria-pressed={isSlotActive}
              className={`${styles.mealSlotChip} ${isSlotActive ? styles.mealSlotChipActive : ""}`}
              onClick={async (): Promise<void> => {
                const currentCourses = recipe.courses || [];
                const nextCourses = isSlotActive
                  ? currentCourses.filter((c: string): boolean => c.toLowerCase() !== slotName.toLowerCase())
                  : [...currentCourses, slotName];
                showToast(isSlotActive ? `Removed "${slotName}" tag` : `Tagged as "${slotName}"`);
                await onUpdateRecipe({ ...recipe, courses: nextCourses, updatedAt: new Date().toISOString() });
              }}
              title={`Click to ${isSlotActive ? "remove" : "add"} ${slotName} tag`}
            >
              <span>{icon}</span>
              <span>{slotName}</span>
              <span className={styles.slotChipStatus}>{isSlotActive ? <CheckIcon width={11} height={11} /> : "+"}</span>
            </button>
          );
        })}
        </div>
      </details>

      <section className={styles.metaContainer}>
        <div className={styles.controlsRow}>
          <div className={styles.controlsGroup}>
            <span style={{ fontSize: "0.8125rem", color: "var(--muted)", fontWeight: 600 }}>Scale:</span>
            <div className={styles.scaleTyper}>
              <input
                type="text"
                data-testid="recipe_view.scale_input"
                className={styles.scaleInput}
                value={scaleInputText}
                aria-label="Recipe scale multiplier (e.g. 1.22x)"
                onChange={(e: ChangeEvent<HTMLInputElement>): void => {
                  setScaleInputText(e.target.value);
                  const parsed = parseScaleMultiplier(e.target.value);
                  if (parsed !== null) setMultiplier(parsed);
                }}
                onBlur={(): void => setScaleInputText(`${multiplier}x`)}
              />
            </div>
            <SegmentedControl
              value={multiplier}
              onChange={(val: number): void => {
                setMultiplier(val);
                setScaleInputText(`${val}x`);
              }}
              options={[{ value: 0.5, label: "1/2x" }, { value: 1, label: "1x" }, { value: 2, label: "2x" }, { value: 3, label: "3x" }]}
            />
          </div>
          <div className={styles.controlsGroup}>
            <SegmentedControl value={unitSystem} onChange={setUnitSystem} options={[{ value: "US", label: "US" }, { value: "Metric", label: "Metric" }]} />
          </div>
        </div>
      </section>

      <div className={styles.contentArea}>
        <div className={styles.columnsGrid}>
          <RecipeIngredientsColumn
            recipe={recipe}
            ingredientGroups={scaledRecipe.ingredientGroups}
            unitSystem={unitSystem}
            combinedDictionary={combinedDictionary}
            ingredientsCollapsed={ingredientsCollapsed}
            onToggleCollapse={(): void => setIngredientsCollapsed((prev) => !prev)}
            checkedIngredients={checkedIngredients}
            onToggleChecked={(id): void => setCheckedIngredients((prev) => ({ ...prev, [id]: !prev[id] }))}
            inlineConvertedUnits={inlineConvertedUnits}
            openUnitSelectorKey={openUnitSelectorKey}
            onSetOpenUnitSelectorKey={setOpenUnitSelectorKey}
            onApplyInlineUnitConvert={handleApplyInlineUnitConvert}
            onRemoveInlineConvertedUnit={(key): void =>
              setInlineConvertedUnits((prev) => {
                const next = { ...prev };
                delete next[key];
                return next;
              })
            }
            appliedSubstitutions={appliedSubstitutions}
            onApplySubstitution={(key, label): void => setAppliedSubstitutions((prev) => ({ ...prev, [key]: label }))}
            openSubstitutionsKey={openSubstitutionsKey}
            onSetOpenSubstitutionsKey={setOpenSubstitutionsKey}
            onRejectSubstitution={handleRejectSubstitution}
            onRestoreSubstitutions={handleRestoreSubstitutions}
          />
          <RecipeDirectionsColumn directionGroups={scaledRecipe.directionGroups} />
        </div>

        <RecipeBottomSections
          recipe={recipe}
          newNoteInput={newNoteInput}
          onChangeNewNoteInput={setNewNoteInput}
          onAddInlineNote={(): void => {
            const trimmed = newNoteInput.trim();
            if (!trimmed) return;
            void (async (): Promise<void> => {
              await onUpdateRecipe(appendRecipeNote(recipe, trimmed));
              setNewNoteInput("");
              showToast("Note added");
            })();
          }}
          onOpenLogModal={(): void => setShowLogModal(true)}
          nutritionCollapsed={nutritionCollapsed}
          onToggleNutritionCollapse={(): void => setNutritionCollapsed((previous): boolean => !previous)}
          nutritionEstimate={nutritionEstimate}
        />
      </div>

      <div className={styles.mobileStickyBar}>
        <Button type="button" variant="primary" data-testid="recipe_view.mobile_cook_btn" icon={<ChefHatIcon width={18} height={18} />} onClick={(): void => onOpenCookMode(multiplier)} style={{ width: "100%", justifyContent: "center" }}>
          Cook Mode
        </Button>
      </div>

      {showFolderModal && (
        <FolderAssignmentModal recipe={recipe} collections={collections} onSaveCollection={onSaveCollection} onUpdateRecipe={onUpdateRecipe} onClose={(): void => setShowFolderModal(false)} />
      )}
      {showMealPlanModal && (
        <AddToMealPlanModal recipe={recipe} onSuccess={(): void => showToast(`Added "${recipe.title}" to meal plan`)} onClose={(): void => setShowMealPlanModal(false)} />
      )}
      {showUnitConverterModal && (
        <QuickUnitConverterModal userIngredients={userIngredients} onClose={(): void => setShowUnitConverterModal(false)} />
      )}
      {showHistoryModal && (
        <RecipeHistoryModal
          recipeId={recipe.id}
          onRestore={async (restored: Recipe): Promise<void> => {
            await onUpdateRecipe(restored);
            showToast("Restored previous version snapshot");
          }}
          onClose={(): void => setShowHistoryModal(false)}
        />
      )}
      <ConfirmDialog isOpen={showDeleteConfirm} title="Delete Recipe" message={`Move "${recipe.title}" to trash?`} confirmLabel="Move to Trash" isDanger onConfirm={onDelete} onCancel={(): void => setShowDeleteConfirm(false)} />

      {showLogModal && (
        <ConfirmDialog
          isOpen
          title="Log Cooking Session"
          confirmLabel="Save Log"
          onConfirm={(): void => {
            const newEntry: CookLogEntry = {
              id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              date: new Date().toISOString(),
              note: logNotes.trim() || undefined,
              rating: logRating
            };
            void (async (): Promise<void> => {
              await onUpdateRecipe({ ...recipe, cookLog: [newEntry, ...(recipe.cookLog || [])], updatedAt: new Date().toISOString() });
              setShowLogModal(false);
              setLogNotes("");
              showToast("Cook logged!");
            })();
          }}
          onCancel={(): void => setShowLogModal(false)}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: 4 }}>Rating</label>
              <div style={{ display: "flex", gap: 8 }}>
                {[1, 2, 3, 4, 5].map((star: number): ReactElement => (
                  <button
                    key={star}
                    type="button"
                    data-testid="recipe_view.log_star_btn"
                    title={TOOLTIPS.rateStar}
                    aria-label={`Rate ${star} out of 5 stars`}
                    onClick={(): void => setLogRating(star)}
                    style={{ background: "none", border: "none", cursor: "pointer", color: star <= logRating ? "var(--accent)" : "var(--border)", padding: 2 }}
                  >
                    <StarIcon width={22} height={22} fill={star <= logRating ? "currentColor" : "none"} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: 4 }}>Cooking Notes</label>
              <textarea
                data-testid="recipe_view.log_notes_textarea"
                aria-label="Cooking session notes"
                value={logNotes}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setLogNotes(e.target.value)}
                placeholder="How did it turn out? Any changes?"
                rows={3}
                style={{ width: "100%", padding: "var(--px-8) var(--px-12)", borderRadius: "var(--radius-md)", border: "var(--px-1) solid var(--border)", background: "var(--surface)", color: "var(--text)", fontFamily: "inherit", fontSize: "0.875rem" }}
              />
            </div>
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
};
