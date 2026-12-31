import { useState, type ChangeEvent, type FC, type ReactElement } from "react";
import type { Collection, RecipeRating } from "../../domain/recipe/types";
import { CheckIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import styles from "./RecipeEditor.module.css";

interface EditorMetadataSectionProps {
  servings: number;
  onChangeServings: (value: number) => void;
  servingSize: string;
  onChangeServingSize: (value: string) => void;
  prepMinutes: number | undefined;
  onChangePrepMinutes: (value: number | undefined) => void;
  cookMinutes: number | undefined;
  onChangeCookMinutes: (value: number | undefined) => void;
  courses: string[];
  onChangeCourses: (next: string[]) => void;
  tags: string[];
  onChangeTags: (next: string[]) => void;
  rating: RecipeRating;
  onChangeRating: (value: RecipeRating) => void;
  collections?: Collection[];
  selectedCollectionIds: string[];
  onChangeSelectedCollections: (next: string[]) => void;
}

const COURSE_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snack", "Dessert", "Appetizer", "Side Dish", "Drink"] as const;

export const EditorMetadataSection: FC<EditorMetadataSectionProps> = ({
  servings,
  onChangeServings,
  servingSize,
  onChangeServingSize,
  prepMinutes,
  onChangePrepMinutes,
  cookMinutes,
  onChangeCookMinutes,
  courses,
  onChangeCourses,
  tags,
  onChangeTags,
  rating,
  onChangeRating,
  collections,
  selectedCollectionIds,
  onChangeSelectedCollections
}): ReactElement => {
  const [customTagInput, setCustomTagInput] = useState<string>("");

  const addCustomTag = (): void => {
    const trimmed = customTagInput.trim().toLowerCase();
    if (trimmed && !tags.includes(trimmed)) {
      onChangeTags([...tags, trimmed]);
      setCustomTagInput("");
    }
  };

  return (
    <div className={styles.section}>
      <div className={styles.metaGrid}>
        <div className={styles.metaField}>
          <label className={styles.label} htmlFor="editor.servings_input">Servings</label>
          <input
            id="editor.servings_input"
            data-testid="editor.servings_input"
            className={styles.input}
            type="number"
            onWheel={(e): void => e.currentTarget.blur()}
            min={1}
            value={servings}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeServings(parseInt(e.target.value, 10) || 1)}
          />
        </div>
        <div className={styles.metaField}>
          <label className={styles.label} htmlFor="editor.serving_size_input">Serving size</label>
          <input
            id="editor.serving_size_input"
            data-testid="editor.serving_size_input"
            className={styles.input}
            type="text"
            placeholder="e.g. 1 slice or 1 cup"
            maxLength={120}
            value={servingSize}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeServingSize(e.target.value)}
          />
        </div>
        <div className={styles.metaField}>
          <label className={styles.label} htmlFor="editor.prep_min_input">Prep (min)</label>
          <input
            id="editor.prep_min_input"
            data-testid="editor.prep_min_input"
            className={styles.input}
            type="number"
            onWheel={(e): void => e.currentTarget.blur()}
            min={0}
            value={prepMinutes ?? ""}
            onChange={(e: ChangeEvent<HTMLInputElement>): void =>
              onChangePrepMinutes(e.target.value ? parseInt(e.target.value, 10) : undefined)
            }
          />
        </div>
        <div className={styles.metaField}>
          <label className={styles.label} htmlFor="editor.cook_min_input">Cook (min)</label>
          <input
            id="editor.cook_min_input"
            data-testid="editor.cook_min_input"
            className={styles.input}
            type="number"
            onWheel={(e): void => e.currentTarget.blur()}
            min={0}
            value={cookMinutes ?? ""}
            onChange={(e: ChangeEvent<HTMLInputElement>): void =>
              onChangeCookMinutes(e.target.value ? parseInt(e.target.value, 10) : undefined)
            }
          />
        </div>

        <div className={styles.metaField} style={{ gridColumn: "1 / -1" }}>
          <label className={styles.label}>Meal Categories & Slots</label>
          <div className={styles.tagChipRow}>
            {COURSE_SLOTS.map((cat: string): ReactElement => {
              const isSelected = courses.some((c: string): boolean => c.toLowerCase() === cat.toLowerCase());
              return (
                <button
                  key={cat}
                  type="button"
                  data-testid="editor.course_chip"
                  className={`${styles.tagToggleChip} ${isSelected ? styles.tagToggleChipActive : ""}`}
                  onClick={(): void => {
                    onChangeCourses(
                      isSelected
                        ? courses.filter((c: string): boolean => c.toLowerCase() !== cat.toLowerCase())
                        : [...courses, cat]
                    );
                  }}
                >
                  <span>{cat}</span>
                  {isSelected ? <CheckIcon width={12} height={12} /> : <span>+</span>}
                </button>
              );
            })}
          </div>

          {tags.length > 0 && (
            <div className={styles.tagChipRow} style={{ marginTop: 6 }}>
              {tags.map((t: string): ReactElement => (
                <span key={t} className={styles.customTagChip}>
                  #{t}
                  <button
                    type="button"
                    data-testid="editor.remove_tag_btn"
                    className={styles.tagRemoveBtn}
                    onClick={(): void => onChangeTags(tags.filter((item: string): boolean => item !== t))}
                    aria-label={`Remove tag ${t}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className={styles.addTagRow}>
            <input
              type="text"
              data-testid="editor.add_tag_input"
              aria-label="Custom recipe tag"
              className={styles.addTagInput}
              placeholder="Add custom tag (e.g. quick, holiday)..."
              value={customTagInput}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setCustomTagInput(e.target.value)}
              onKeyDown={(e): void => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomTag();
                }
              }}
            />
            <Button type="button" variant="secondary" size="sm" data-testid="editor.add_tag_btn" onClick={addCustomTag}>
              Add Tag
            </Button>
          </div>
        </div>

        <div className={styles.metaField}>
          <label className={styles.label} htmlFor="editor.rating_select">Rating</label>
          <select
            id="editor.rating_select"
            data-testid="editor.rating_select"
            className={styles.input}
            value={rating}
            onChange={(e: ChangeEvent<HTMLSelectElement>): void =>
              onChangeRating((parseInt(e.target.value, 10) || 0) as RecipeRating)
            }
          >
            <option value={0}>No rating</option>
            <option value={1}>1 star</option>
            <option value={2}>2 stars</option>
            <option value={3}>3 stars</option>
            <option value={4}>4 stars</option>
            <option value={5}>5 stars</option>
          </select>
        </div>
      </div>

      {collections && collections.length > 0 && (
        <div className={styles.metaField}>
          <span className={styles.label}>Collections</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--px-6)" }}>
            {collections.map((col: Collection): ReactElement => {
              const isSelected = selectedCollectionIds.includes(col.id);
              return (
                <Button
                  key={col.id}
                  type="button"
                  data-testid="editor.collection_btn"
                  variant={isSelected ? "primary" : "secondary"}
                  size="sm"
                  onClick={(): void => {
                    onChangeSelectedCollections(
                      isSelected
                        ? selectedCollectionIds.filter((id) => id !== col.id)
                        : [...selectedCollectionIds, col.id]
                    );
                  }}
                >
                  {isSelected && <CheckIcon width={12} height={12} />}
                  {col.name}
                </Button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
