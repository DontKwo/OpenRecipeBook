import { useState, type FC, type ReactElement, type ChangeEvent } from "react";
import type { Collection, Recipe } from "../../domain/recipe/types";
import { FolderIcon, PlusIcon, EditIcon, TrashIcon, CheckIcon } from "../../ui/icons";
import { Dialog } from "../../ui/Dialog";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";

export interface FolderManagerModalProps {
  collections: Collection[];
  recipes: Recipe[];
  onSaveCollection: (collection: Collection) => Promise<void> | void;
  onDeleteCollection: (collectionId: string) => Promise<void> | void;
  onOpenCollection?: (collectionId: string) => void;
  onAddRecipesToCollection?: (collectionId: string) => void;
  onClose: () => void;
}

export const FolderManagerModal: FC<FolderManagerModalProps> = ({
  collections,
  recipes,
  onSaveCollection,
  onDeleteCollection,
  onOpenCollection,
  onAddRecipesToCollection,
  onClose
}): ReactElement => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [newFolderName, setNewFolderName] = useState<string>("");
  const [deletingCol, setDeletingCol] = useState<Collection | null>(null);

  const handleStartEdit = (col: Collection): void => {
    setEditingId(col.id);
    setEditName(col.name);
  };

  const handleSaveEdit = async (col: Collection): Promise<void> => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    await onSaveCollection({ ...col, name: trimmed });
    setEditingId(null);
  };

  const handleCreate = async (): Promise<void> => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const existing = collections.find(
      (c: Collection): boolean => c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setNewFolderName("");
      onOpenCollection?.(existing.id);
      if (onAddRecipesToCollection) {
        onAddRecipesToCollection(existing.id);
        onClose();
      }
      return;
    }
    const newCol: Collection = {
      id: `col-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      createdAt: new Date().toISOString()
    };
    await onSaveCollection(newCol);
    setNewFolderName("");
    if (onOpenCollection) {
      onOpenCollection(newCol.id);
    }
    if (onAddRecipesToCollection) {
      onAddRecipesToCollection(newCol.id);
      onClose();
    }
  };

  const getRecipeCount = (colId: string): number => {
    return recipes.filter((r: Recipe): boolean => r.collectionIds?.includes(colId) ?? false).length;
  };

  return (
    <>
      <Dialog
        isOpen
        onClose={onClose}
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <FolderIcon width={20} height={20} />
            Manage Folders
          </span>
        }
        maxWidth={460}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
            <Button
              type="button"
              variant="secondary"
              data-testid="folder_manager.done_btn"
              onClick={onClose}
            >
              Done
            </Button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          {/* New folder row */}
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type="text"
              data-testid="folder_manager.new_name_input"
              aria-label="New folder name"
              placeholder="New folder name..."
              value={newFolderName}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setNewFolderName(e.target.value)}
              onKeyDown={(e): void => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleCreate();
                }
              }}
              style={{
                flex: 1,
                padding: "var(--px-8) var(--px-12)",
                borderRadius: "var(--radius-md)",
                border: "var(--px-1) solid var(--border)",
                background: "var(--surface)",
                color: "var(--text)",
                fontSize: "0.9375rem"
              }}
            />
            <Button
              type="button" variant="primary" size="sm" data-testid="folder_manager.create_btn"
              icon={<PlusIcon width={16} height={16} />}
              onClick={handleCreate}
              disabled={!newFolderName.trim()}
            >
              Create
            </Button>
          </div>

          {/* List of folders */}
          <div className="ui-rubber-scroll" data-overscroll="contain" style={{ overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: 8, maxHeight: 300 }}>
            {collections.length === 0 ? (
              <div style={{ padding: "var(--space-4)", textAlign: "center", color: "var(--muted)" }}>
                No folders created yet.
              </div>
            ) : (
              collections.map((col: Collection): ReactElement => {
                const count = getRecipeCount(col.id);
                const isEditing = editingId === col.id;

                return (
                  <div
                    key={col.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "var(--px-8) var(--px-12)",
                      borderRadius: "var(--radius-md)",
                      background: "var(--surface-alt)",
                      border: "var(--px-1) solid var(--border)",
                      gap: 8
                    }}
                  >
                    {isEditing ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flex: 1 }}>
                        <input
                          type="text"
                          data-testid="folder_manager.edit_name_input"
                          aria-label={`Edit folder name for ${col.name}`}
                          value={editName}
                          onChange={(e: ChangeEvent<HTMLInputElement>): void => setEditName(e.target.value)}
                          onKeyDown={(e): void => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleSaveEdit(col);
                            }
                          }}
                          autoFocus
                          style={{
                            flex: 1,
                            padding: "var(--px-4) var(--px-8)",
                            borderRadius: "var(--radius-sm)",
                            border: "var(--px-1) solid var(--accent)",
                            background: "var(--surface)",
                            color: "var(--text)"
                          }}
                        />
                        <Button
                          type="button" variant="primary" size="sm" data-testid="folder_manager.save_edit_btn"
                          aria-label={`Save folder name ${col.name}`}
                          icon={<CheckIcon width={14} height={14} />}
                          onClick={(): Promise<void> => handleSaveEdit(col)}
                        />
                      </div>
                    ) : (
                      <>
                        <button type="button" data-testid="folder_manager.folder_row_btn" onClick={(): void => {
                            if (onOpenCollection) {
                              onOpenCollection(col.id);
                              onClose();
                            }
                          }} style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            flex: 1,
                            minWidth: 0,
                            border: "none",
                            background: "transparent",
                            color: "var(--text)",
                            padding: "var(--px-4) 0",
                            cursor: onOpenCollection ? "pointer" : "default",
                            textAlign: "left"
                          }}
                        >
                          <FolderIcon width={18} height={18} style={{ color: "var(--accent)", flexShrink: 0 }} />
                          <span
                            style={{
                              fontWeight: 600,
                              fontSize: "0.9375rem",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap"
                            }}
                          >
                            {col.name}
                          </span>
                          <span style={{ fontSize: "0.75rem", color: "var(--muted)", flexShrink: 0 }}>({count})</span>
                        </button>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                          {onOpenCollection && (
                            <Button type="button" variant="secondary" size="sm" data-testid="folder_manager.open_btn" onClick={(): void => {
                                onOpenCollection(col.id);
                                onClose();
                              }}>
                              Open
                            </Button>
                          )}
                          {onAddRecipesToCollection && (
                            <Button
                              type="button" variant="primary" size="sm" data-testid="folder_manager.add_recipes_btn"
                              icon={<PlusIcon width={14} height={14} />}
                              aria-label={`Add recipes to ${col.name}`}
                              onClick={(): void => {
                                onOpenCollection?.(col.id);
                                onAddRecipesToCollection(col.id);
                                onClose();
                              }}
                            >
                              Add
                            </Button>
                          )}
                          <Button
                            type="button" variant="ghost" size="sm" data-testid="folder_manager.edit_btn"
                            icon={<EditIcon width={16} height={16} />}
                            aria-label={`Edit ${col.name}`}
                            onClick={(): void => handleStartEdit(col)}
                          />
                          <Button
                            type="button" variant="ghost" size="sm" data-testid="folder_manager.delete_btn"
                            icon={<TrashIcon width={16} height={16} />}
                            aria-label={`Delete ${col.name}`}
                            onClick={(): void => setDeletingCol(col)}
                          />
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Dialog>

      {deletingCol && (
        <ConfirmDialog
          isOpen
          title="Delete Folder"
          message={`Are you sure you want to delete folder "${deletingCol.name}"? Recipes in this folder will not be deleted.`}
          confirmLabel="Delete Folder"
          isDanger
          onConfirm={(): void => {
            void onDeleteCollection(deletingCol.id);
            setDeletingCol(null);
          }}
          onCancel={(): void => setDeletingCol(null)}
        />
      )}
    </>
  );
};

