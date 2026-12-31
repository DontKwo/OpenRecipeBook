import { useState, useRef, useEffect, useMemo, type FC, type ReactElement, type ChangeEvent } from "react";
import type {
  Recipe,
  RecipeRating,
  DictionaryIngredient,
  Collection,
  Ingredient,
  Step,
  IngredientGroup,
  DirectionGroup
} from "../../domain/recipe/types";
import { normalizeRecipe } from "../../domain/recipe/normalize";
import { parseIngredient } from "../../domain/scaling/parseIngredient";
import { importRecipesFromUrl } from "../../domain/import/nativeFetch";
import { extractRecipesFromHtml } from "../../domain/import/jsonld";
import { parsePlainTextRecipe } from "../../domain/import/textRecipeParser";
import { resolvePhotoUrl } from "../../domain/recipe/photoPipeline";
import { LinkIcon, CameraIcon, FileTextIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import { EditorImportModals } from "./EditorImportModals";
import { EditorMetadataSection } from "./EditorMetadataSection";
import {
  EditorDirectionsSection,
  EditorIngredientsSection,
  type DirectionRow,
  type IngredientRow
} from "./EditorListsSection";
import styles from "./RecipeEditor.module.css";

export type { DirectionRow, IngredientRow };

export interface RecipeEditorProps {
  initialRecipe?: Recipe;
  initialImportUrl?: string;
  collections?: Collection[];
  userIngredients?: DictionaryIngredient[];
  onSave: (recipe: Recipe) => Promise<void>;
  onCancel: () => void;
}

interface DraftState {
  savedAt: number;
  title: string;
  description: string;
  servings: number;
  servingSize?: string;
  prepMinutes?: number;
  cookMinutes?: number;
  courses: string[];
  tags?: string[];
  selectedCollectionIds: string[];
  notes: string;
  rating: RecipeRating;
  sourceUrl: string;
  sourceName: string;
  photoIds?: string[];
  nutrition?: Record<string, string>;
  categories?: string[];
  servingsLabel?: string;
  ingredients: IngredientRow[];
  directions: DirectionRow[];
}

const buildInitialIngredients = (recipe?: Partial<Recipe>): IngredientRow[] => {
  if (!recipe?.ingredientGroups?.length) return [{ id: "ing-1", isHeading: false, raw: "" }];
  const rows: IngredientRow[] = [];
  for (const group of recipe.ingredientGroups) {
    if (group.heading) {
      rows.push({ id: `hdr-ing-${Math.random().toString(36).slice(2, 8)}`, isHeading: true, headingText: group.heading, raw: "" });
    }
    for (const item of group.items) {
      rows.push({
        id: item.id || `ing-${Math.random().toString(36).slice(2, 8)}`,
        isHeading: false,
        raw: item.raw,
        ingredientId: item.ingredientId,
        note: item.note,
        scalable: item.scalable
      });
    }
  }
  return rows.length > 0 ? rows : [{ id: "ing-1", isHeading: false, raw: "" }];
};

const buildInitialDirections = (recipe?: Partial<Recipe>): DirectionRow[] => {
  if (!recipe?.directionGroups?.length) return [{ id: "step-1", isHeading: false, text: "", showNote: false }];
  const rows: DirectionRow[] = [];
  for (const group of recipe.directionGroups) {
    if (group.heading) {
      rows.push({ id: `hdr-dir-${Math.random().toString(36).slice(2, 8)}`, isHeading: true, headingText: group.heading, text: "" });
    }
    for (const step of group.steps) {
      rows.push({
        id: step.id || `step-${Math.random().toString(36).slice(2, 8)}`,
        isHeading: false,
        text: step.text,
        note: step.note,
        showNote: Boolean(step.note),
        timers: step.timers,
        photoId: step.photoId
      });
    }
  }
  return rows.length > 0 ? rows : [{ id: "step-1", isHeading: false, text: "", showNote: false }];
};

function moveListRow<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

function draftSignature(draft: Omit<DraftState, "savedAt">): string {
  const { ingredients, directions, ...fields } = draft;
  const normalizedIngredients = ingredients.map(({ id: _id, ...row }) => row);
  const normalizedDirections = directions.map(({ id: _id, showNote: _showNote, ...row }) => row);
  return JSON.stringify({ ...fields, ingredients: normalizedIngredients, directions: normalizedDirections });
}

export const RecipeEditor: FC<RecipeEditorProps> = ({
  initialRecipe,
  initialImportUrl,
  collections,
  onSave,
  onCancel
}): ReactElement => {
  const draftKey = `openrecipebook_draft_${initialRecipe?.id || "new"}`;
  const [recipeId] = useState<string>((): string => initialRecipe?.id || `recipe-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveInProgress = useRef(false);
  const [title, setTitle] = useState<string>(initialRecipe?.title || "");
  const [description, setDescription] = useState<string>(initialRecipe?.description || "");
  const [servings, setServings] = useState<number>(initialRecipe?.servings || 4);
  const [servingSize, setServingSize] = useState<string>(initialRecipe?.servingSize ?? "");
  const [prepMinutes, setPrepMinutes] = useState<number | undefined>(initialRecipe?.prepMinutes);
  const [cookMinutes, setCookMinutes] = useState<number | undefined>(initialRecipe?.cookMinutes);
  const [courses, setCourses] = useState<string[]>(() =>
    initialRecipe?.courses?.length ? [...initialRecipe.courses] : ["Dinner"]
  );
  const [tags, setTags] = useState<string[]>(initialRecipe?.tags || []);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>(initialRecipe?.collectionIds || []);
  const [notes, setNotes] = useState<string>(initialRecipe?.notes || "");
  const [rating, setRating] = useState<RecipeRating>(initialRecipe?.rating || 0);
  const [sourceUrl, setSourceUrl] = useState<string>(initialRecipe?.sourceUrl || "");
  const [sourceName, setSourceName] = useState<string>(initialRecipe?.sourceName || "");
  const [photoIds, setPhotoIds] = useState<string[]>(initialRecipe?.photoIds || []);
  const [nutrition, setNutrition] = useState<Record<string, string> | undefined>(initialRecipe?.nutrition);
  const [categories, setCategories] = useState<string[]>(initialRecipe?.categories || []);
  const [servingsLabel, setServingsLabel] = useState<string | undefined>(initialRecipe?.servingsLabel);
  const [ingredients, setIngredients] = useState<IngredientRow[]>(() => buildInitialIngredients(initialRecipe));
  const [directions, setDirections] = useState<DirectionRow[]>(() => buildInitialDirections(initialRecipe));
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);
  const [hasRestoredDraft, setHasRestoredDraft] = useState<boolean>(false);
  const [showUrlModal, setShowUrlModal] = useState<boolean>(Boolean(initialImportUrl));
  const [importUrl, setImportUrl] = useState<string>(initialImportUrl || "");
  const [isFetchingUrl, setIsFetchingUrl] = useState<boolean>(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [pastedHtmlSource, setPastedHtmlSource] = useState<string>("");
  const [showPasteModal, setShowPasteModal] = useState<boolean>(false);
  const [pastedBlob, setPastedBlob] = useState<string>("");
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const draft = useMemo((): Omit<DraftState, "savedAt"> => ({
    title, description, servings, servingSize, prepMinutes, cookMinutes, courses, tags, selectedCollectionIds,
    notes, rating, sourceUrl, sourceName, photoIds, nutrition, categories, servingsLabel, ingredients, directions
  }), [
    title, description, servings, servingSize, prepMinutes, cookMinutes, courses, tags, selectedCollectionIds,
    notes, rating, sourceUrl, sourceName, photoIds, nutrition, categories, servingsLabel, ingredients, directions
  ]);
  const signature = draftSignature(draft);
  const [originalSignature] = useState(signature);
  const hasChanges = signature !== originalSignature;
  const [loadedDraft] = useState<DraftState | null>((): DraftState | null => {
    try {
      const parsed: DraftState | null = JSON.parse(localStorage.getItem(draftKey) ?? "null");
      const initialUpdatedAt = initialRecipe ? new Date(initialRecipe.updatedAt).getTime() : 0;
      if (!parsed?.savedAt || parsed.savedAt <= initialUpdatedAt || !Array.isArray(parsed.ingredients) ||
        !Array.isArray(parsed.directions)) return null;
      const { savedAt: _savedAt, ...fields } = parsed;
      const comparable = { ...draft, ...fields, servingSize: parsed.servingSize ?? draft.servingSize };
      return draftSignature(comparable) === originalSignature ? null : parsed;
    } catch {
      return null;
    }
  });
  const [draftReady, setDraftReady] = useState(false);

  useEffect((): void => {
    if (loadedDraft) {
      const parsed = loadedDraft;
      setTitle(parsed.title);
      setDescription(parsed.description);
      setServings(parsed.servings);
      setServingSize(parsed.servingSize ?? initialRecipe?.servingSize ?? "");
      setPrepMinutes(parsed.prepMinutes);
      setCookMinutes(parsed.cookMinutes);
      if (parsed.courses) setCourses(parsed.courses);
      else if ((parsed as unknown as { course?: string }).course) setCourses([(parsed as unknown as { course: string }).course]);
      if (parsed.tags) setTags(parsed.tags);
      setSelectedCollectionIds(parsed.selectedCollectionIds);
      setNotes(parsed.notes);
      setRating(parsed.rating);
      setSourceUrl(parsed.sourceUrl);
      setSourceName(parsed.sourceName);
      if (parsed.photoIds) setPhotoIds(parsed.photoIds);
      setNutrition(parsed.nutrition ?? initialRecipe?.nutrition);
      if (parsed.categories) setCategories(parsed.categories);
      if (parsed.servingsLabel) setServingsLabel(parsed.servingsLabel);
      setIngredients(parsed.ingredients);
      setDirections(parsed.directions);
      setHasRestoredDraft(true);
    }
    setDraftReady(true);
  }, [loadedDraft, initialRecipe]);

  useEffect((): void => {
    if (!draftReady) return;
    try {
      if (hasChanges) localStorage.setItem(draftKey, JSON.stringify({ ...draft, savedAt: Date.now() }));
      else localStorage.removeItem(draftKey);
    } catch {
      // LocalStorage full or blocked
    }
  }, [draftKey, draftReady, hasChanges, draft]);

  const requestCancel = (): void => {
    if (saving) return;
    if (hasChanges) setShowDiscardConfirm(true);
    else onCancel();
  };

  useEffect(() => {
    if (initialImportUrl && !initialRecipe) {
      setImportUrl(initialImportUrl);
      setShowUrlModal(true);
      setUrlError(null);
    }
  }, [initialImportUrl, initialRecipe]);

  const populateFromParsedRecipe = (recipe: Partial<Recipe>): void => {
    if (recipe.title) setTitle(recipe.title);
    if (recipe.description) setDescription(recipe.description);
    if (recipe.servings) setServings(recipe.servings);
    if (recipe.servingSize) setServingSize(recipe.servingSize);
    if (recipe.servingsLabel) setServingsLabel(recipe.servingsLabel);
    if (recipe.prepMinutes !== undefined) setPrepMinutes(recipe.prepMinutes);
    if (recipe.cookMinutes !== undefined) setCookMinutes(recipe.cookMinutes);
    if (recipe.courses?.length) setCourses(recipe.courses);
    if (recipe.categories?.length) setCategories(recipe.categories);
    if (recipe.tags?.length) setTags(recipe.tags);
    if (recipe.rating && recipe.rating > 0) setRating(recipe.rating);
    if (recipe.photoIds?.length) setPhotoIds([...recipe.photoIds]);
    if (recipe.nutrition) setNutrition({ ...recipe.nutrition });
    if (recipe.sourceUrl) setSourceUrl(recipe.sourceUrl);
    if (recipe.sourceName) setSourceName(recipe.sourceName);
    if (recipe.notes) setNotes(recipe.notes);
    if (recipe.ingredientGroups?.length) setIngredients(buildInitialIngredients(recipe));
    if (recipe.directionGroups?.length) setDirections(buildInitialDirections(recipe));
  };

  const applyParsedPlainText = (rawText: string, overrideSourceUrl?: string): void => {
    const parsed = parsePlainTextRecipe(rawText);
    populateFromParsedRecipe({
      title: parsed.title && parsed.title !== "Untitled Recipe" ? parsed.title : undefined,
      description: parsed.description,
      servings: parsed.servings,
      prepMinutes: parsed.prepMinutes,
      cookMinutes: parsed.cookMinutes,
      sourceUrl: overrideSourceUrl || parsed.sourceUrl,
      notes: parsed.notes,
      ingredientGroups: parsed.ingredientGroups.map((group) => ({
        heading: group.heading,
        items: group.items.map((itemRaw) => ({
          id: `ing-${Math.random().toString(36).slice(2, 8)}`,
          raw: itemRaw,
          name: itemRaw,
          scalable: true
        }))
      })),
      directionGroups: parsed.directionGroups.map((group) => ({
        heading: group.heading,
        steps: group.steps.map((stepText) => ({
          id: `step-${Math.random().toString(36).slice(2, 8)}`,
          text: stepText
        }))
      }))
    });
  };

  const handleFetchUrl = async (): Promise<void> => {
    if (!importUrl.trim()) return;
    setIsFetchingUrl(true);
    setUrlError(null);
    try {
      const result = await importRecipesFromUrl(importUrl.trim());
      if (result.ok && result.recipes.length > 0) {
        populateFromParsedRecipe(result.recipes[0]);
        setShowUrlModal(false);
        setImportUrl("");
      } else {
        setUrlError(result.error || "Could not extract recipe automatically. Paste the recipe text below.");
      }
    } catch (err: unknown) {
      setUrlError(err instanceof Error ? err.message : "Failed to fetch webpage. Paste the recipe text below.");
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleParsePastedHtml = (): void => {
    if (!pastedHtmlSource.trim()) return;
    const trimmedSourceUrl = importUrl.trim() || undefined;
    if (/<script\b|<html\b|itemtype\s*=|"@type"\s*:\s*"Recipe"/i.test(pastedHtmlSource)) {
      const extracted = extractRecipesFromHtml(pastedHtmlSource, trimmedSourceUrl);
      if (extracted.length > 0) {
        const rec = extracted[0];
        if (trimmedSourceUrl) rec.sourceUrl = trimmedSourceUrl;
        populateFromParsedRecipe(rec);
        setShowUrlModal(false);
        setPastedHtmlSource("");
        setImportUrl("");
        return;
      }
    }
    const plain = parsePlainTextRecipe(pastedHtmlSource);
    if (plain.ingredientGroups.some((group) => group.items.length > 0) || plain.directionGroups.some((group) => group.steps.length > 0)) {
      applyParsedPlainText(pastedHtmlSource, trimmedSourceUrl);
      setShowUrlModal(false);
      setPastedHtmlSource("");
      setImportUrl("");
      return;
    }
    setUrlError("Could not detect ingredients or instructions in the pasted content.");
  };

  const handleSubmit = async (): Promise<void> => {
    if (!title.trim() || saveInProgress.current) return;
    saveInProgress.current = true;
    setSaving(true);
    setSaveError(null);

    const ingredientGroups: IngredientGroup[] = [];
    let currentGroupHeading: string | undefined;
    let currentGroupItems: Ingredient[] = [];
    for (const row of ingredients) {
      if (row.isHeading) {
        if (currentGroupItems.length > 0) {
          ingredientGroups.push({ heading: currentGroupHeading, items: currentGroupItems });
          currentGroupItems = [];
        }
        currentGroupHeading = row.headingText?.trim() || undefined;
      } else if (row.raw.trim()) {
        const trimmed = row.raw.trim();
        const parsed = parseIngredient(trimmed);
        currentGroupItems.push({
          ...parsed.ingredient,
          id: row.id,
          raw: trimmed,
          note: row.note ?? parsed.ingredient.note,
          ingredientId: row.ingredientId ?? parsed.ingredient.ingredientId,
          scalable: row.scalable ?? parsed.ingredient.scalable
        });
      }
    }
    if (currentGroupItems.length > 0 || ingredientGroups.length === 0) {
      ingredientGroups.push({ heading: currentGroupHeading, items: currentGroupItems });
    }

    const directionGroups: DirectionGroup[] = [];
    let currentDirHeading: string | undefined;
    let currentDirSteps: Step[] = [];
    for (const row of directions) {
      if (row.isHeading) {
        if (currentDirSteps.length > 0) {
          directionGroups.push({ heading: currentDirHeading, steps: currentDirSteps });
          currentDirSteps = [];
        }
        currentDirHeading = row.headingText?.trim() || undefined;
      } else if (row.text.trim()) {
        currentDirSteps.push({
          id: row.id,
          text: row.text.trim(),
          note: row.note?.trim() || undefined,
          timers: row.timers,
          photoId: row.photoId
        });
      }
    }
    if (currentDirSteps.length > 0 || directionGroups.length === 0) {
      directionGroups.push({ heading: currentDirHeading, steps: currentDirSteps });
    }

    try {
      await onSave(
        normalizeRecipe({
          id: recipeId,
          title: title.trim(),
          description: description.trim() || undefined,
          sourceUrl: sourceUrl.trim() || undefined,
          sourceName: sourceName.trim() || undefined,
          servings: servings || 4,
          servingsLabel,
          servingSize: servingSize.trim() || undefined,
          prepMinutes,
          cookMinutes,
          ingredientGroups,
          directionGroups,
          nutrition,
          notes: notes.trim() || undefined,
          cookLog: initialRecipe?.cookLog || [],
          courses: courses.length > 0 ? courses : ["Dinner"],
          categories,
          collectionIds: selectedCollectionIds,
          tags,
          rating,
          favorite: initialRecipe?.favorite || false,
          photoIds,
          disallowedSubstitutions: initialRecipe?.disallowedSubstitutions || {},
          createdAt: initialRecipe?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          schemaVersion: 1
        })
      );
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // Storage may be unavailable in private browsing.
      }
    } catch (error: unknown) {
      setSaveError(error instanceof Error ? error.message : "Couldn't save this recipe. Please try again.");
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  };

  return (
    <div className={styles.container} onKeyDown={(event): void => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        requestCancel();
      }
    }}>
      <div className={styles.editorHeader}>
        <h2>{initialRecipe ? "Edit recipe" : "New recipe"}</h2>
        <div className={styles.editorActions}>
        <Button
          type="button"
          variant="secondary"
          data-testid="editor.cancel_btn"
          disabled={saving}
          onClick={requestCancel}
        >
          Cancel
        </Button>
        <Button type="button" variant="primary" data-testid="editor.save_btn" className="ui-pulse-confirm" onClick={(): void => { void handleSubmit(); }} disabled={!title.trim() || saving}>
          {saving ? "Saving..." : "Save Recipe"}
        </Button>
        </div>
      </div>
      {saveError && <p className={styles.saveError} role="alert">{saveError}</p>}

      <input
        ref={fileInputRef}
        type="file"
        hidden
        className="ui-sr-only"
        data-testid="editor.text_file_input"
        aria-label="Import recipe from text or markdown file"
        accept=".txt,.md"
        onChange={(e: ChangeEvent<HTMLInputElement>): void => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (ev): void => {
            if (typeof ev.target?.result === "string" && ev.target.result) {
              applyParsedPlainText(ev.target.result);
            }
          };
          reader.readAsText(file);
          e.target.value = "";
        }}
      />
      <input
        ref={photoInputRef}
        type="file"
        hidden
        className="ui-sr-only"
        data-testid="editor.photo_file_input"
        aria-label="Scan recipe photo for OCR"
        accept="image/*"
        capture="environment"
        onChange={(e: ChangeEvent<HTMLInputElement>): void => {
          if (!e.target.files?.[0]) return;
          setOcrStatus("Photo selected. Review and adjust parsed details.");
          setTimeout((): void => setOcrStatus(null), 4000);
          e.target.value = "";
        }}
      />

      <div className={styles.importToolbar}>
        <Button type="button" variant="secondary" size="sm" data-testid="editor.import_url_btn" onClick={(): void => setShowUrlModal(true)}>
          <LinkIcon width={14} height={14} /> Import Link
        </Button>
        <Button type="button" variant="secondary" size="sm" data-testid="editor.paste_text_btn" onClick={(): void => setShowPasteModal(true)}>
          <FileTextIcon width={14} height={14} /> Paste Text
        </Button>
        <Button type="button" variant="secondary" size="sm" data-testid="editor.text_file_btn" onClick={(): void => fileInputRef.current?.click()}>
          <FileTextIcon width={14} height={14} /> Text File
        </Button>
        <Button type="button" variant="secondary" size="sm" data-testid="editor.scan_photo_btn" onClick={(): void => photoInputRef.current?.click()}>
          <CameraIcon width={14} height={14} /> Scan Photo
        </Button>
        {hasRestoredDraft && <span className={styles.draftBadge}>Restored unsaved draft</span>}
      </div>

      {ocrStatus && <div className={styles.draftBadge}>{ocrStatus}</div>}

      <input
        type="text"
        data-testid="editor.title_input"
        className={styles.titleInput}
        placeholder="Recipe title (required)"
        value={title}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setTitle(e.target.value)}
        required
      />

      {photoIds.length > 0 && (
        <div
          data-testid="editor-imported-photo-card"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3)",
            padding: "var(--space-3)",
            borderRadius: "var(--radius-md)",
            border: "var(--px-1) solid var(--border)",
            background: "var(--surface-alt)"
          }}
        >
          <img
            src={resolvePhotoUrl(photoIds[0])}
            alt={title || "Imported recipe preview"}
            referrerPolicy="no-referrer"
            style={{ width: 88, height: 66, objectFit: "cover", borderRadius: "var(--radius-sm)", flexShrink: 0 }}
          />
          <div style={{ flex: 1, minWidth: 0, fontSize: "0.8125rem", color: "var(--muted)" }}>
            <div style={{ fontWeight: 600, color: "var(--text)" }}>Recipe Photo Attached</div>
            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{photoIds[0]}</div>
          </div>
          <Button type="button" variant="ghost" size="sm" data-testid="editor.remove_photo_btn" onClick={(): void => setPhotoIds([])}>
            Remove
          </Button>
        </div>
      )}

      <EditorMetadataSection
        servings={servings}
        onChangeServings={setServings}
        servingSize={servingSize}
        onChangeServingSize={setServingSize}
        prepMinutes={prepMinutes}
        onChangePrepMinutes={setPrepMinutes}
        cookMinutes={cookMinutes}
        onChangeCookMinutes={setCookMinutes}
        courses={courses}
        onChangeCourses={setCourses}
        tags={tags}
        onChangeTags={setTags}
        rating={rating}
        onChangeRating={setRating}
        collections={collections}
        selectedCollectionIds={selectedCollectionIds}
        onChangeSelectedCollections={setSelectedCollectionIds}
      />

      <EditorIngredientsSection
        ingredients={ingredients}
        onAddRow={(): void =>
          setIngredients((prev) => [...prev, { id: `ing-${Math.random().toString(36).slice(2, 8)}`, isHeading: false, raw: "" }])
        }
        onAddHeading={(): void =>
          setIngredients((prev) => [...prev, { id: `hdr-ing-${Math.random().toString(36).slice(2, 8)}`, isHeading: true, headingText: "", raw: "" }])
        }
        onUpdateRow={(index, patch): void =>
          setIngredients((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)))
        }
        onDeleteRow={(index): void =>
          setIngredients((prev) =>
            prev.length <= 1 ? [{ id: "ing-1", isHeading: false, raw: "" }] : prev.filter((_, idx) => idx !== index)
          )
        }
        onMoveRow={(from, to): void => setIngredients((prev) => moveListRow(prev, from, to))}
      />

      <EditorDirectionsSection
        directions={directions}
        onAddRow={(): void =>
          setDirections((prev) => [
            ...prev,
            { id: `step-${Math.random().toString(36).slice(2, 8)}`, isHeading: false, text: "", showNote: false }
          ])
        }
        onAddHeading={(): void =>
          setDirections((prev) => [
            ...prev,
            { id: `hdr-dir-${Math.random().toString(36).slice(2, 8)}`, isHeading: true, headingText: "", text: "" }
          ])
        }
        onUpdateRow={(index, patch): void =>
          setDirections((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)))
        }
        onDeleteRow={(index): void =>
          setDirections((prev) =>
            prev.length <= 1 ? [{ id: "step-1", isHeading: false, text: "", showNote: false }] : prev.filter((_, idx) => idx !== index)
          )
        }
        onMoveRow={(from, to): void => setDirections((prev) => moveListRow(prev, from, to))}
      />

      <div className={styles.section}>
        <div className={styles.metaField}>
          <label className={styles.label} htmlFor="editor.description_textarea">Description</label>
          <textarea
            id="editor.description_textarea"
            data-testid="editor.description_textarea"
            className={styles.stepTextarea}
            placeholder="Brief summary or background..."
            value={description}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setDescription(e.target.value)}
          />
        </div>
        <div className={styles.metaField}>
          <label className={styles.label} htmlFor="editor.notes_textarea">Cook's Notes</label>
          <textarea
            id="editor.notes_textarea"
            data-testid="editor.notes_textarea"
            className={styles.stepTextarea}
            placeholder="Serving suggestions, variations, or tips..."
            value={notes}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setNotes(e.target.value)}
          />
        </div>
        <div className={styles.metaGrid}>
          <div className={styles.metaField}>
            <label className={styles.label} htmlFor="editor.source_url_input">Source URL</label>
            <input
              id="editor.source_url_input"
              data-testid="editor.source_url_input"
              type="url"
              className={styles.input}
              placeholder="https://..." // noqa: 26
              value={sourceUrl}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setSourceUrl(e.target.value)}
            />
          </div>
          <div className={styles.metaField}>
            <label className={styles.label} htmlFor="editor.source_name_input">Credit / Source Name</label>
            <input
              id="editor.source_name_input"
              data-testid="editor.source_name_input"
              type="text"
              className={styles.input}
              placeholder="e.g. Grandma, Food & Wine"
              value={sourceName}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setSourceName(e.target.value)}
            />
          </div>
        </div>
      </div>

      <EditorImportModals
        showDiscardConfirm={showDiscardConfirm}
        onConfirmDiscard={(): void => {
          try {
            localStorage.removeItem(draftKey);
          } catch {
            // Ignore
          }
          setShowDiscardConfirm(false);
          onCancel();
        }}
        onCancelDiscard={(): void => setShowDiscardConfirm(false)}
        showUrlModal={showUrlModal}
        importUrl={importUrl}
        isFetchingUrl={isFetchingUrl}
        urlError={urlError}
        pastedHtmlSource={pastedHtmlSource}
        onChangeImportUrl={setImportUrl}
        onFetchUrl={(): void => {
          void handleFetchUrl();
        }}
        onChangePastedHtml={setPastedHtmlSource}
        onParsePastedHtml={handleParsePastedHtml}
        onCloseUrlModal={(): void => {
          setShowUrlModal(false);
          setUrlError(null);
        }}
        showPasteModal={showPasteModal}
        pastedBlob={pastedBlob}
        onChangePastedBlob={setPastedBlob}
        onApplyPasteAll={(): void => {
          if (pastedBlob.trim()) applyParsedPlainText(pastedBlob);
          setShowPasteModal(false);
          setPastedBlob("");
        }}
        onClosePasteModal={(): void => setShowPasteModal(false)}
      />
    </div>
  );
};
