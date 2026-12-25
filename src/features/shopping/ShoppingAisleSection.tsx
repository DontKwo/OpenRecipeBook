import type { ChangeEvent, FC, FormEvent, MouseEvent, ReactElement } from "react";
import type { ShoppingItem, ShoppingList } from "../../domain/recipe/types";
import { CheckIcon, MoreIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Menu } from "../../ui/Menu";
import styles from "./ShoppingListView.module.css";

interface ShoppingAisleSectionProps {
  aisle: string;
  items: ShoppingItem[];
  lists: ShoppingList[];
  currentListId: string;
  editingItemId: string | null;
  editingText: string;
  onChangeEditingText: (v: string) => void;
  onToggleAisleItems: (aisle: string, checkStatus: boolean, e: MouseEvent) => void;
  onToggleItem: (itemId: string) => void;
  onStartInlineEdit: (item: ShoppingItem) => void;
  onSaveInlineEdit: (itemId: string, e?: FormEvent) => void;
  onTogglePantry: (itemId: string) => void;
  onPickAisle: (item: ShoppingItem) => void;
  onMoveItemToList: (itemId: string, targetListId: string) => void;
  onDeleteItem: (itemId: string) => void;
}

export const ShoppingAisleSection: FC<ShoppingAisleSectionProps> = ({
  aisle,
  items,
  lists,
  currentListId,
  editingItemId,
  editingText,
  onChangeEditingText,
  onToggleAisleItems,
  onToggleItem,
  onStartInlineEdit,
  onSaveInlineEdit,
  onTogglePantry,
  onPickAisle,
  onMoveItemToList,
  onDeleteItem
}): ReactElement => {
  const allAisleChecked = items.length > 0 && items.every((itemEntry) => itemEntry.checked);

  return (
    <div className={styles.aisleSection}>
      <div className={styles.aisleHeader}>
        <h2 className={styles.aisleTitle}>
          {aisle} ({items.length})
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="shopping.toggle_aisle_btn"
          onClick={(e: MouseEvent<HTMLButtonElement>): void => onToggleAisleItems(aisle, !allAisleChecked, e)}
        >
          {allAisleChecked ? "Uncheck all" : "Check all"}
        </Button>
      </div>

      {items.map((item: ShoppingItem) => {
        const isEditing = editingItemId === item.id;

        return (
          <div key={item.id} className={styles.itemRow}>
            <input
              type="checkbox"
              className={styles.itemCheckbox}
              data-testid="shopping.item_checkbox"
              checked={item.checked}
              onChange={(): void => onToggleItem(item.id)}
              aria-label={`Mark ${item.text} as completed`}
            />

            {isEditing ? (
              <form
                onSubmit={(e: FormEvent): void => onSaveInlineEdit(item.id, e)}
                style={{ display: "flex", gap: "var(--px-4)", flex: 1 }}
              >
                <input
                  type="text"
                  autoFocus
                  data-testid="shopping.edit_item_input"
                  aria-label="Edit shopping list item"
                  value={editingText}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeEditingText(e.target.value)}
                  onBlur={(): void => onSaveInlineEdit(item.id)}
                  className={styles.addInput}
                  style={{ padding: "var(--px-4) var(--px-8)", fontSize: "0.9375rem" }}
                />
                <IconButton icon={<CheckIcon width={14} height={14} />} aria-label="Save edit" type="submit" size="sm" className="ui-pulse-confirm" />
              </form>
            ) : (
              <button
                type="button"
                data-testid="shopping.item_text_btn"
                className={item.checked ? styles.itemTextChecked : styles.itemText}
                onClick={(): void => onToggleItem(item.id)}
                onDoubleClick={(): void => onStartInlineEdit(item)}
                style={{ background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", font: "inherit" }}
              >
                {item.text}
              </button>
            )}

            <div className={styles.itemActions}>
              <Menu
                trigger={<IconButton icon={<MoreIcon width={16} height={16} />} aria-label={`Actions for ${item.text}`} size="sm" />}
                items={[
                  { id: `edit-${item.id}`, label: "Edit Text", onClick: (): void => onStartInlineEdit(item) },
                  {
                    id: `pantry-${item.id}`,
                    label: item.inPantry ? "Move to Grocery List" : "I Have This (Pantry)",
                    onClick: (): void => onTogglePantry(item.id)
                  },
                  { id: `aisle-${item.id}`, label: "Change Aisle", onClick: (): void => onPickAisle(item) },
                  ...(lists.length > 1
                    ? lists
                        .filter((l) => l.id !== currentListId)
                        .map((target) => ({
                          id: `move-${target.id}`,
                          label: `Move to ${target.name}`,
                          onClick: (): void => onMoveItemToList(item.id, target.id)
                        }))
                    : []),
                  {
                    id: `delete-${item.id}`,
                    label: "Delete",
                    danger: true,
                    onClick: (): void => onDeleteItem(item.id) // # noqa: 81
                  }
                ]}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
