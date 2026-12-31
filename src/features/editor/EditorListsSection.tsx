import type { ChangeEvent, FC, ReactElement } from "react";
import type { StepTimer } from "../../domain/recipe/types";
import { parseIngredient } from "../../domain/scaling/parseIngredient";
import { FileTextIcon, PlusIcon, TrashIcon, ChevronUp, ChevronDown } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import styles from "./RecipeEditor.module.css";

export interface IngredientRow {
  id: string;
  isHeading: boolean;
  headingText?: string;
  raw: string;
  ingredientId?: string;
  note?: string;
  scalable?: boolean;
}

export interface DirectionRow {
  id: string;
  isHeading: boolean;
  headingText?: string;
  text: string;
  note?: string;
  showNote?: boolean;
  timers?: StepTimer[];
  photoId?: string;
}

interface EditorIngredientsSectionProps {
  ingredients: IngredientRow[];
  onAddRow: () => void;
  onAddHeading: () => void;
  onUpdateRow: (index: number, patch: Partial<IngredientRow>) => void;
  onDeleteRow: (index: number) => void;
  onMoveRow: (from: number, to: number) => void;
}

export const EditorIngredientsSection: FC<EditorIngredientsSectionProps> = ({
  ingredients,
  onAddRow,
  onAddHeading,
  onUpdateRow,
  onDeleteRow,
  onMoveRow
}): ReactElement => (
  <div className={styles.section}>
    <div className={styles.sectionHeader}>
      <h2 className={styles.sectionTitle}>Ingredients</h2>
    </div>

    {ingredients.map((item: IngredientRow, idx: number): ReactElement => {
      if (item.isHeading) {
        return (
          <div key={item.id} className={styles.headingRow}>
            <input
              type="text"
              data-testid="editor.ing_heading_input"
              aria-label="Ingredient section heading"
              className={styles.headingInput}
              placeholder="Section heading (e.g. Marinade, Sauce)..."
              value={item.headingText || ""}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => onUpdateRow(idx, { headingText: e.target.value })}
            />
            <div className={styles.rowActions}>
              <IconButton
                icon={<ChevronUp width={16} height={16} />}
                aria-label="Move section up"
                size="sm"
                data-testid="editor.ing_heading_up_btn"
                disabled={idx === 0}
                onClick={(): void => onMoveRow(idx, idx - 1)}
              />
              <IconButton
                icon={<ChevronDown width={16} height={16} />}
                aria-label="Move section down"
                size="sm"
                data-testid="editor.ing_heading_down_btn"
                disabled={idx === ingredients.length - 1}
                onClick={(): void => onMoveRow(idx, idx + 1)}
              />
              <IconButton
                icon={<TrashIcon width={16} height={16} />}
                aria-label="Delete section"
                size="sm"
                data-testid="editor.ing_heading_del_btn"
                onClick={(): void => onDeleteRow(idx)}
              />
            </div>
          </div>
        );
      }

      const parsed = item.raw.trim() ? parseIngredient(item.raw.trim()) : null;
      const qtyStr = parsed?.ingredient.quantity
        ? parsed.ingredient.quantity.kind === "single"
          ? String(parsed.ingredient.quantity.value)
          : `${parsed.ingredient.quantity.min}-${parsed.ingredient.quantity.max}`
        : null;

      return (
        <div key={item.id} className={styles.rowItem}>
          <div className={styles.rowContent}>
            <input
              type="text"
              data-testid="editor.ing_row_input"
              aria-label={`Ingredient row ${idx + 1}`}
              className={styles.rowInput}
              placeholder="e.g. 2 cups all-purpose flour, sifted"
              value={item.raw}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => onUpdateRow(idx, { raw: e.target.value })}
            />
            {parsed && item.raw.trim() && (
              <div className={styles.parseChips}>
                {qtyStr && <span className={styles.parseChip}>Qty: {qtyStr}</span>}
                {parsed.ingredient.unit && <span className={styles.parseChip}>Unit: {parsed.ingredient.unit}</span>}
                {parsed.ingredient.name && <span className={styles.parseChip}>Item: {parsed.ingredient.name}</span>}
              </div>
            )}
          </div>
          <div className={styles.rowActions}>
            <IconButton
              icon={<ChevronUp width={16} height={16} />}
              aria-label="Move ingredient up"
              size="sm"
              data-testid="editor.ing_up_btn"
              disabled={idx === 0}
              onClick={(): void => onMoveRow(idx, idx - 1)}
            />
            <IconButton
              icon={<ChevronDown width={16} height={16} />}
              aria-label="Move ingredient down"
              size="sm"
              data-testid="editor.ing_down_btn"
              disabled={idx === ingredients.length - 1}
              onClick={(): void => onMoveRow(idx, idx + 1)}
            />
            <IconButton
              icon={<TrashIcon width={16} height={16} />}
              aria-label="Delete ingredient"
              size="sm"
              data-testid="editor.ing_del_btn"
              onClick={(): void => onDeleteRow(idx)}
            />
          </div>
        </div>
      );
    })}

    <div className={styles.sectionActions}>
      <Button type="button" variant="secondary" size="sm" data-testid="editor.add_ingredient_btn" onClick={onAddRow}>
        <PlusIcon width={14} height={14} /> Add Ingredient
      </Button>
      <Button type="button" variant="ghost" size="sm" data-testid="editor.add_ing_heading_btn" onClick={onAddHeading}>
        <PlusIcon width={14} height={14} /> Add Heading
      </Button>
    </div>
  </div>
);

interface EditorDirectionsSectionProps {
  directions: DirectionRow[];
  onAddRow: () => void;
  onAddHeading: () => void;
  onUpdateRow: (index: number, patch: Partial<DirectionRow>) => void;
  onDeleteRow: (index: number) => void;
  onMoveRow: (from: number, to: number) => void;
}

export const EditorDirectionsSection: FC<EditorDirectionsSectionProps> = ({
  directions,
  onAddRow,
  onAddHeading,
  onUpdateRow,
  onDeleteRow,
  onMoveRow
}): ReactElement => (
  <div className={styles.section}>
    <div className={styles.sectionHeader}>
      <h2 className={styles.sectionTitle}>Directions</h2>
    </div>

    {directions.map((step: DirectionRow, idx: number): ReactElement => {
      if (step.isHeading) {
        return (
          <div key={step.id} className={styles.headingRow}>
            <input
              type="text"
              data-testid="editor.dir_heading_input"
              aria-label="Directions section heading"
              className={styles.headingInput}
              placeholder="Section heading (e.g. Dough, Frosting)..."
              value={step.headingText || ""}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => onUpdateRow(idx, { headingText: e.target.value })}
            />
            <div className={styles.rowActions}>
              <IconButton
                icon={<ChevronUp width={16} height={16} />}
                aria-label="Move section up"
                size="sm"
                data-testid="editor.dir_heading_up_btn"
                disabled={idx === 0}
                onClick={(): void => onMoveRow(idx, idx - 1)}
              />
              <IconButton
                icon={<ChevronDown width={16} height={16} />}
                aria-label="Move section down"
                size="sm"
                data-testid="editor.dir_heading_down_btn"
                disabled={idx === directions.length - 1}
                onClick={(): void => onMoveRow(idx, idx + 1)}
              />
              <IconButton
                icon={<TrashIcon width={16} height={16} />}
                aria-label="Delete section"
                size="sm"
                data-testid="editor.dir_heading_del_btn"
                onClick={(): void => onDeleteRow(idx)}
              />
            </div>
          </div>
        );
      }

      return (
        <div key={step.id} className={styles.rowItem}>
          <div className={styles.rowContent}>
            <textarea
              data-testid="editor.dir_step_textarea"
              aria-label={`Step ${idx + 1}`}
              className={styles.stepTextarea}
              placeholder={`Step ${idx + 1}...`}
              value={step.text}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => onUpdateRow(idx, { text: e.target.value })}
            />
            {step.showNote && (
              <div className={styles.noteRow}>
                <input
                  type="text"
                  data-testid="editor.dir_note_input"
                  aria-label={`Step ${idx + 1} note`}
                  className={styles.noteInput}
                  placeholder="Step note or tip..."
                  value={step.note || ""}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => onUpdateRow(idx, { note: e.target.value })}
                />
              </div>
            )}
          </div>
          <div className={styles.rowActions}>
            <IconButton
              icon={<FileTextIcon width={16} height={16} />}
              aria-label="Toggle step note"
              size="sm"
              data-testid="editor.dir_note_toggle_btn"
              onClick={(): void => onUpdateRow(idx, { showNote: !step.showNote })}
            />
            <IconButton
              icon={<ChevronUp width={16} height={16} />}
              aria-label="Move step up"
              size="sm"
              data-testid="editor.dir_up_btn"
              disabled={idx === 0}
              onClick={(): void => onMoveRow(idx, idx - 1)}
            />
            <IconButton
              icon={<ChevronDown width={16} height={16} />}
              aria-label="Move step down"
              size="sm"
              data-testid="editor.dir_down_btn"
              disabled={idx === directions.length - 1}
              onClick={(): void => onMoveRow(idx, idx + 1)}
            />
            <IconButton
              icon={<TrashIcon width={16} height={16} />}
              aria-label="Delete step"
              size="sm"
              data-testid="editor.dir_del_btn"
              onClick={(): void => onDeleteRow(idx)}
            />
          </div>
        </div>
      );
    })}

    <div className={styles.sectionActions}>
      <Button type="button" variant="secondary" size="sm" data-testid="editor.add_step_btn" onClick={onAddRow}>
        <PlusIcon width={14} height={14} /> Add Step
      </Button>
      <Button type="button" variant="ghost" size="sm" data-testid="editor.add_dir_heading_btn" onClick={onAddHeading}>
        <PlusIcon width={14} height={14} /> Add Heading
      </Button>
    </div>
  </div>
);
