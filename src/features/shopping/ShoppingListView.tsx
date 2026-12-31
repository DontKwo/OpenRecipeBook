import { useState, useMemo, useRef, type FC, type ReactElement, type ChangeEvent, type FormEvent } from "react";
import type { ShoppingList, ShoppingItem } from "../../domain/recipe/types";
import {
  formatShoppingListAsText,
  buildShoppingItemFromIngredient,
  getOrderedAisles,
  sortAisleGroups,
  reorderAisles
} from "../../domain/shopping/shoppingService";
import { PlusIcon, SearchIcon, MoreIcon, XIcon, ShoppingCartIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Menu } from "../../ui/Menu";
import { useToast } from "../../ui/Toast";
import { ShoppingAisleSection } from "./ShoppingAisleSection";
import { ShoppingModals } from "./ShoppingModals";
import styles from "./ShoppingListView.module.css";

export interface ShoppingListViewProps {
  lists: ShoppingList[];
  onSaveList: (list: ShoppingList) => void;
  onCreateList: (name: string) => Promise<ShoppingList>;
  onRestoreItems: (listId: string, items: ShoppingItem[]) => Promise<void>;
  onDeleteList: (listId: string) => void;
  onOpenPlanner: () => void;
}

export const ShoppingListView: FC<ShoppingListViewProps> = ({
  lists,
  onSaveList,
  onCreateList,
  onRestoreItems,
  onDeleteList,
  onOpenPlanner
}): ReactElement => {
  const { showToast } = useToast();

  const [activeListId, setActiveListId] = useState<string>(() => lists[0]?.id || "");
  const [newItemText, setNewItemText] = useState<string>("");
  const [newListName, setNewListName] = useState<string>("");
  const [creatingList, setCreatingList] = useState(false);
  const creatingListRef = useRef(false);
  const [showNewListModal, setShowNewListModal] = useState<boolean>(false);
  const [showAisleModal, setShowAisleModal] = useState<boolean>(false);
  const [showResetAisleConfirm, setShowResetAisleConfirm] = useState<boolean>(false);
  const [showDeleteListConfirm, setShowDeleteListConfirm] = useState<boolean>(false);
  const [customAisleInput, setCustomAisleInput] = useState<string>("");
  const [itemFilterQuery, setItemFilterQuery] = useState<string>("");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>("");
  const [aislePickerItem, setAislePickerItem] = useState<ShoppingItem | null>(null);

  const currentList = useMemo((): ShoppingList | undefined => {
    return lists.find((l: ShoppingList): boolean => l.id === activeListId) || lists[0];
  }, [lists, activeListId]);

  const orderedAisleList = useMemo((): string[] => getOrderedAisles(currentList), [currentList]);

  const handleToggleItem = (itemId: string): void => {
    if (!currentList) return;
    const updatedItems = currentList.items.map((item) => (item.id === itemId ? { ...item, checked: !item.checked } : item));
    onSaveList({ ...currentList, items: updatedItems });
  };

  const handleDeleteItem = (itemId: string): void => {
    if (!currentList) return;
    const itemToDelete = currentList.items.find((item) => item.id === itemId);
    if (!itemToDelete) return;
    const remaining = currentList.items.filter((item) => item.id !== itemId);
    onSaveList({ ...currentList, items: remaining });
    showToast({
      message: `Removed "${itemToDelete.text}"`,
      undo: (): void => { void onRestoreItems(currentList.id, [itemToDelete]); },
      undoLabel: "Undo"
    });
  };

  const handleTogglePantry = (itemId: string): void => {
    if (!currentList) return;
    const targetItem = currentList.items.find((i) => i.id === itemId);
    if (!targetItem) return;
    const nextInPantry = !targetItem.inPantry;
    const updated = currentList.items.map((item) =>
      item.id === itemId ? { ...item, inPantry: nextInPantry, checked: nextInPantry ? false : item.checked } : item
    );
    onSaveList({ ...currentList, items: updated });
    showToast(nextInPantry ? `Moved "${targetItem.text}" to Pantry` : `Moved "${targetItem.text}" to Grocery List`);
  };

  const handleMoveItemToList = (itemId: string, targetListId: string): void => {
    if (!currentList || !targetListId || targetListId === currentList.id) return;
    const itemToMove = currentList.items.find((item) => item.id === itemId);
    const targetList = lists.find((l) => l.id === targetListId);
    if (!itemToMove || !targetList) return;
    onSaveList({ ...currentList, items: currentList.items.filter((item) => item.id !== itemId) });
    onSaveList({ ...targetList, items: [...targetList.items, itemToMove] });
    showToast(`Moved to ${targetList.name}`);
  };

  const handleChangeItemAisle = (itemId: string, newAisle: string): void => {
    if (!currentList || !newAisle) return;
    const updated = currentList.items.map((item) => (item.id === itemId ? { ...item, aisle: newAisle } : item));
    onSaveList({ ...currentList, items: updated });
    setAislePickerItem(null);
  };

  const handleAddItem = (e: FormEvent): void => {
    e.preventDefault();
    if (!currentList || !newItemText.trim()) return;
    onSaveList({ ...currentList, items: [...currentList.items, buildShoppingItemFromIngredient(newItemText.trim())] });
    setNewItemText("");
  };

  const handleClearChecked = (): void => {
    if (!currentList) return;
    const checkedItems = currentList.items.filter((item) => item.checked);
    if (checkedItems.length === 0) return;
    const remaining = currentList.items.filter((item) => !item.checked);
    onSaveList({ ...currentList, items: remaining });
    showToast({
      message: `Cleared ${checkedItems.length} completed items`,
      undo: (): void => { void onRestoreItems(currentList.id, checkedItems); },
      undoLabel: "Undo"
    });
  };

  const handleToggleAisleItems = (aisle: string, checkStatus: boolean, e: { stopPropagation: () => void }): void => {
    e.stopPropagation();
    if (!currentList) return;
    const updated = currentList.items.map((item) =>
      (item.aisle || "Other") === aisle ? { ...item, checked: checkStatus } : item
    );
    onSaveList({ ...currentList, items: updated });
  };

  const handleStartInlineEdit = (item: ShoppingItem): void => {
    setEditingItemId(item.id);
    setEditingText(item.text);
  };

  const handleSaveInlineEdit = (itemId: string, e?: FormEvent): void => {
    e?.preventDefault();
    if (!currentList) return;
    const trimmed = editingText.trim();
    if (trimmed) {
      const updated = currentList.items.map((item) => (item.id === itemId ? { ...item, text: trimmed } : item));
      onSaveList({ ...currentList, items: updated });
    }
    setEditingItemId(null);
  };

  const handleCopyText = async (): Promise<void> => {
    if (!currentList) return;
    try {
      await navigator.clipboard.writeText(formatShoppingListAsText(currentList));
      showToast("Shopping list copied to clipboard");
    } catch {
      showToast("Unable to copy to clipboard");
    }
  };

  const handleShare = async (): Promise<void> => {
    if (!currentList) return;
    const formatted = formatShoppingListAsText(currentList);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: currentList.name, text: formatted });
        return;
      } catch {
        // Fall back to clipboard
      }
    }
    await handleCopyText();
  };

  const selectList = (listId: string): void => {
    setActiveListId(listId);
    setItemFilterQuery("");
    setEditingItemId(null);
  };

  const createList = async (name: string): Promise<void> => {
    if (!name.trim() || creatingListRef.current) return;
    creatingListRef.current = true;
    setCreatingList(true);
    try {
      const list = await onCreateList(name.trim());
      selectList(list.id);
      setNewListName("");
      setShowNewListModal(false);
    } catch {
      showToast("Could not create the shopping list. Try again.");
    } finally {
      creatingListRef.current = false;
      setCreatingList(false);
    }
  };

  const handleMoveAisle = (index: number, direction: "up" | "down"): void => {
    if (!currentList) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    onSaveList({ ...currentList, aisleOrder: reorderAisles(orderedAisleList, index, targetIndex) });
  };

  const handleAddCustomAisle = (e: FormEvent): void => {
    e.preventDefault();
    const trimmed = customAisleInput.trim();
    if (!currentList || !trimmed) return;
    if (orderedAisleList.includes(trimmed)) {
      setCustomAisleInput("");
      return;
    }
    onSaveList({
      ...currentList,
      customAisles: [...(currentList.customAisles || []), trimmed],
      aisleOrder: [...orderedAisleList, trimmed]
    });
    setCustomAisleInput("");
  };

  const displayedItems = useMemo((): ShoppingItem[] => {
    if (!currentList) return [];
    const q = itemFilterQuery.toLowerCase().trim();
    if (!q) return currentList.items;
    return currentList.items.filter(
      (item) => item.text.toLowerCase().includes(q) || (item.aisle || "Other").toLowerCase().includes(q)
    );
  }, [currentList, itemFilterQuery]);

  const pantryItems = useMemo(() => displayedItems.filter((i) => Boolean(i.inPantry)), [displayedItems]);
  const activeGroceryItems = useMemo(() => displayedItems.filter((i) => !i.inPantry), [displayedItems]);

  const sortedAisleSections = useMemo(() => {
    const rawGroups: Record<string, ShoppingItem[]> = {};
    for (const item of activeGroceryItems) {
      const aisle = item.aisle || "Other";
      if (!rawGroups[aisle]) rawGroups[aisle] = [];
      rawGroups[aisle].push(item);
    }
    return sortAisleGroups(rawGroups, orderedAisleList);
  }, [activeGroceryItems, orderedAisleList]);

  if (!currentList) {
    return (
      <div className={styles.emptyState}>
        <h2>No Shopping Lists</h2>
        <Button type="button" variant="primary" data-testid="shopping.create_first_list_btn"
          disabled={creatingList} onClick={(): void => { void createList("Weekly Groceries"); }}>
          Create First List
        </Button>
      </div>
    );
  }

  const checkedCount = currentList.items.filter((i) => i.checked).length;
  const totalCount = currentList.items.length;

  return (
    <div className={styles.container}>
      <h1 className={styles.pageTitle}>Shopping</h1>
      <div className={styles.headerRow}>
        <div className={styles.titleArea}>
          <select
            className={styles.titleSelect}
            data-testid="shopping.list_select"
            value={currentList.id}
            onChange={(e: ChangeEvent<HTMLSelectElement>): void => selectList(e.target.value)}
            aria-label="Select shopping list"
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </div>

        <div className={styles.headerActions}>
          <Button type="button" variant="secondary" size="sm" data-testid="shopping.new_list_btn" onClick={(): void => setShowNewListModal(true)}>
            <PlusIcon width={14} height={14} /> New
          </Button>
          {checkedCount > 0 && (
            <Button type="button" variant="secondary" size="sm" data-testid="shopping.clear_checked_btn" onClick={handleClearChecked}>
              Clear Checked ({checkedCount})
            </Button>
          )}
          <Menu
            trigger={<IconButton icon={<MoreIcon width={18} height={18} />} aria-label="Shopping list menu" size="sm" />}
            items={[
              { id: "aisles-order", label: "Aisles Order", onClick: (): void => setShowAisleModal(true) },
              { id: "share", label: "Share List", onClick: handleShare },
              { id: "copy", label: "Copy to Clipboard", onClick: handleCopyText },
              { id: "print", label: "Print List", onClick: (): void => window.print() },
              { id: "clear-checked", label: "Clear Checked", disabled: checkedCount === 0, onClick: handleClearChecked },
              ...(lists.length > 1
                ? [{ id: "delete-list", label: "Delete List", danger: true, onClick: (): void => setShowDeleteListConfirm(true) }]
                : [])
            ]}
          />
        </div>
      </div>

      <form onSubmit={handleAddItem} className={styles.addForm}>
        <input
          type="text"
          className={styles.addInput}
          data-testid="shopping.add_item_input"
          aria-label="Grocery item"
          placeholder="Add grocery item (e.g. 2 gal whole milk)..."
          value={newItemText}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => setNewItemText(e.target.value)}
        />
        <Button type="submit" variant="primary" data-testid="shopping.add_item_btn" className="ui-pulse-confirm" disabled={!newItemText.trim()}>
          Add
        </Button>
      </form>

      <div className={styles.statusStrip}>
        <span>{checkedCount} of {totalCount} completed</span>
        {(totalCount > 5 || itemFilterQuery !== "") && (
          <div className={styles.searchBar}>
            <SearchIcon width={14} height={14} style={{ color: "var(--muted)" }} />
            <input
              type="search"
              className={styles.searchInput}
              data-testid="shopping.filter_items_input"
              aria-label="Filter shopping items"
              placeholder="Filter items..."
              value={itemFilterQuery}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setItemFilterQuery(e.target.value)}
            />
          </div>
        )}
      </div>

      {itemFilterQuery.trim() && displayedItems.length === 0 && (
        <div className={styles.filterEmpty} role="status">
          <p>No items match &ldquo;{itemFilterQuery.trim()}&rdquo;.</p>
          <Button type="button" variant="secondary" data-testid="shopping.show_all_items_btn"
            onClick={(): void => setItemFilterQuery("")}>Show all items</Button>
        </div>
      )}

      {totalCount === 0 && !itemFilterQuery.trim() && (
        <div
          className={styles.emptyState}
          style={{ maxWidth: "var(--px-420)", margin: "0 auto", display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--space-3)" }}
        >
          <ShoppingCartIcon width={32} height={32} style={{ color: "var(--muted)" }} />
          <h3 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: "1.125rem", color: "var(--text)" }}>Your grocery list is empty</h3>
          <p style={{ margin: 0, fontSize: "0.9375rem", color: "var(--muted)" }}>Type an item above, or plan meals and press Add to Shopping.</p>
          <Button type="button" variant="secondary" data-testid="shopping.open_planner_btn" onClick={onOpenPlanner}>
            Open Meal Plan
          </Button>
        </div>
      )}

      {sortedAisleSections.map(({ aisle, items }) => (
        <ShoppingAisleSection
          key={aisle}
          aisle={aisle}
          items={items}
          lists={lists}
          currentListId={currentList.id}
          editingItemId={editingItemId}
          editingText={editingText}
          onChangeEditingText={setEditingText}
          onToggleAisleItems={handleToggleAisleItems}
          onToggleItem={handleToggleItem}
          onStartInlineEdit={handleStartInlineEdit}
          onSaveInlineEdit={handleSaveInlineEdit}
          onTogglePantry={handleTogglePantry}
          onPickAisle={setAislePickerItem}
          onMoveItemToList={handleMoveItemToList}
          onDeleteItem={handleDeleteItem}
        />
      ))}

      {pantryItems.length > 0 && (
        <div style={{ marginTop: "var(--space-6)", border: "var(--px-1) solid var(--border)", borderRadius: "var(--radius-md)", background: "var(--surface-alt)", padding: "var(--space-4)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--px-8)" }}>
            <h3 style={{ margin: 0, fontSize: "0.9375rem", fontWeight: 700, color: "var(--muted)" }}>
              Pantry Staples &bull; Already Have ({pantryItems.length})
            </h3>
            <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>Excluded from grocery trip</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--px-6)" }}>
            {pantryItems.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "var(--px-6) var(--px-10)",
                  background: "var(--surface)",
                  borderRadius: "var(--radius-sm)",
                  border: "var(--px-1) solid var(--border)"
                }}
              >
                <span style={{ color: "var(--muted)", textDecoration: "line-through", fontSize: "0.875rem" }}>{item.text}</span>
                <div style={{ display: "flex", gap: "var(--px-4)" }}>
                  <Button type="button" variant="ghost" size="sm" data-testid="shopping.need_to_buy_btn" style={{ fontSize: "0.75rem", padding: "var(--px-2) var(--px-8)" }} onClick={(): void => handleTogglePantry(item.id)}>
                    Need to Buy &uarr;
                  </Button>
                  <IconButton
                    icon={<XIcon width={14} height={14} />}
                    size="sm"
                    aria-label={`Delete ${item.text}`}
                    onClick={(): void => handleDeleteItem(item.id)} // # noqa: 81
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ShoppingModals
        currentList={currentList}
        orderedAisleList={orderedAisleList}
        showNewListModal={showNewListModal}
        onCloseNewListModal={(): void => setShowNewListModal(false)}
        newListName={newListName}
        onChangeNewListName={setNewListName}
        creatingList={creatingList}
        onCreateNewList={(event: FormEvent): void => {
          event.preventDefault();
          void createList(newListName);
        }}
        showAisleModal={showAisleModal}
        onCloseAisleModal={(): void => setShowAisleModal(false)}
        customAisleInput={customAisleInput}
        onChangeCustomAisleInput={setCustomAisleInput}
        onAddCustomAisle={handleAddCustomAisle}
        onMoveAisle={handleMoveAisle}
        onOpenResetAisles={(): void => setShowResetAisleConfirm(true)}
        aislePickerItem={aislePickerItem}
        onCloseAislePicker={(): void => setAislePickerItem(null)}
        onChangeItemAisle={handleChangeItemAisle}
        showResetAisleConfirm={showResetAisleConfirm}
        onConfirmResetAisle={(): void => {
          onSaveList({ ...currentList, aisleOrder: undefined });
          setShowResetAisleConfirm(false);
        }}
        onCancelResetAisle={(): void => setShowResetAisleConfirm(false)}
        showDeleteListConfirm={showDeleteListConfirm}
        onConfirmDeleteList={(): void => {
          onDeleteList(currentList.id);
          setShowDeleteListConfirm(false);
        }}
        onCancelDeleteList={(): void => setShowDeleteListConfirm(false)}
      />
    </div>
  );
};
