import type { ChangeEvent, FC, FormEvent, ReactElement } from "react";
import type { ShoppingItem, ShoppingList } from "../../domain/recipe/types";
import { ChevronDown, ChevronUp } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import styles from "./ShoppingListView.module.css";

interface ShoppingModalsProps {
  currentList: ShoppingList;
  orderedAisleList: string[];
  showNewListModal: boolean;
  onCloseNewListModal: () => void;
  newListName: string;
  onChangeNewListName: (v: string) => void;
  creatingList: boolean;
  onCreateNewList: (e: FormEvent) => void;
  showAisleModal: boolean;
  onCloseAisleModal: () => void;
  customAisleInput: string;
  onChangeCustomAisleInput: (v: string) => void;
  onAddCustomAisle: (e: FormEvent) => void;
  onMoveAisle: (index: number, direction: "up" | "down") => void;
  onOpenResetAisles: () => void;
  aislePickerItem: ShoppingItem | null;
  onCloseAislePicker: () => void;
  onChangeItemAisle: (itemId: string, newAisle: string) => void;
  showResetAisleConfirm: boolean;
  onConfirmResetAisle: () => void;
  onCancelResetAisle: () => void;
  showDeleteListConfirm: boolean;
  onConfirmDeleteList: () => void;
  onCancelDeleteList: () => void;
}

export const ShoppingModals: FC<ShoppingModalsProps> = ({
  currentList,
  orderedAisleList,
  showNewListModal,
  onCloseNewListModal,
  newListName,
  onChangeNewListName,
  creatingList,
  onCreateNewList,
  showAisleModal,
  onCloseAisleModal,
  customAisleInput,
  onChangeCustomAisleInput,
  onAddCustomAisle,
  onMoveAisle,
  onOpenResetAisles,
  aislePickerItem,
  onCloseAislePicker,
  onChangeItemAisle,
  showResetAisleConfirm,
  onConfirmResetAisle,
  onCancelResetAisle,
  showDeleteListConfirm,
  onConfirmDeleteList,
  onCancelDeleteList
}): ReactElement => (
  <>
    <Dialog isOpen={showNewListModal} title="Create Shopping List" onClose={onCloseNewListModal} maxWidth={400}>
      <form onSubmit={onCreateNewList} style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <input
          type="text"
          autoFocus
          required
          className={styles.addInput}
          data-testid="shopping.new_list_name_input"
          value={newListName}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeNewListName(e.target.value)}
          placeholder="e.g. Costco, Farmer's Market..."
        />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
          <Button type="button" variant="secondary" data-testid="shopping.new_list_cancel_btn" onClick={onCloseNewListModal}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" data-testid="shopping.new_list_create_btn" className="ui-pulse-confirm" disabled={!newListName.trim() || creatingList}>
            {creatingList ? "Creating..." : "Create"}
          </Button>
        </div>
      </form>
    </Dialog>

    <Dialog isOpen={showAisleModal} title={`Aisles Order: ${currentList.name}`} onClose={onCloseAisleModal} maxWidth={480}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--muted)" }}>
          Arrange aisles to match the walking order of this store.
        </p>

        <form onSubmit={onAddCustomAisle} style={{ display: "flex", gap: "var(--space-2)" }}>
          <input
            type="text"
            className={styles.addInput}
            data-testid="shopping.custom_aisle_input"
            value={customAisleInput}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => onChangeCustomAisleInput(e.target.value)}
            placeholder="Add custom aisle name..."
          />
          <Button type="submit" variant="secondary" data-testid="shopping.add_custom_aisle_btn" className="ui-pulse-confirm" disabled={!customAisleInput.trim()}>
            Add
          </Button>
        </form>

        <div className="ui-rubber-scroll" style={{ maxHeight: "var(--px-300)", overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "var(--px-4)" }}>
          {orderedAisleList.map((aisle, idx) => (
            <div
              key={aisle}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "var(--px-6) var(--px-10)",
                background: "var(--surface-alt)",
                borderRadius: "var(--radius-sm)",
                border: "var(--px-1) solid var(--border)"
              }}
            >
              <span style={{ fontSize: "0.875rem", fontWeight: 600 }}>{aisle}</span>
              <div style={{ display: "flex", gap: "var(--px-2)" }}>
                <IconButton
                  icon={<ChevronUp width={14} height={14} />}
                  aria-label={`Move ${aisle} up`}
                  size="sm"
                  disabled={idx === 0}
                  onClick={(): void => onMoveAisle(idx, "up")}
                />
                <IconButton
                  icon={<ChevronDown width={14} height={14} />}
                  aria-label={`Move ${aisle} down`}
                  size="sm"
                  disabled={idx === orderedAisleList.length - 1}
                  onClick={(): void => onMoveAisle(idx, "down")}
                />
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "var(--space-2)" }}>
          <Button type="button" variant="ghost" size="sm" data-testid="shopping.reset_aisles_btn" onClick={onOpenResetAisles}>
            Reset to Default
          </Button>
          <Button type="button" variant="primary" data-testid="shopping.aisles_done_btn" onClick={onCloseAisleModal}>
            Done
          </Button>
        </div>
      </div>
    </Dialog>

    <Dialog isOpen={Boolean(aislePickerItem)} title={`Set Aisle for "${aislePickerItem?.text}"`} onClose={onCloseAislePicker} maxWidth={400}>
      <div className="ui-rubber-scroll" data-overscroll="contain" style={{ overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "var(--px-6)", maxHeight: "var(--px-300)" }}>
        {orderedAisleList.map((aisleOption) => (
          <Button
            key={aisleOption}
            type="button"
            variant={aislePickerItem?.aisle === aisleOption ? "primary" : "secondary"}
            data-testid="shopping.pick_aisle_btn"
            onClick={(): void => {
              if (aislePickerItem) onChangeItemAisle(aislePickerItem.id, aisleOption);
            }}
          >
            {aisleOption}
          </Button>
        ))}
      </div>
    </Dialog>

    <ConfirmDialog
      isOpen={showResetAisleConfirm}
      title="Reset aisle order?"
      message="Restore the default supermarket aisle walk layout for this list?"
      confirmLabel="Reset"
      onConfirm={onConfirmResetAisle}
      onCancel={onCancelResetAisle}
    />

    <ConfirmDialog
      isOpen={showDeleteListConfirm}
      title={`Delete "${currentList.name}"?`}
      message="Are you sure you want to delete this shopping list? All items in it will be removed."
      confirmLabel="Delete List"
      isDanger={true}
      onConfirm={onConfirmDeleteList}
      onCancel={onCancelDeleteList}
    />
  </>
);
