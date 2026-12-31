import { useState, useEffect, useRef, useMemo, type FC, type ReactElement, type ChangeEvent, type DragEvent } from "react";
import type { Recipe } from "../../domain/recipe/types";
import {
  getStorageLocationInfo,
  openSystemStorageFolder,
  changeSaveLocation,
  transferFilesFromOldLocation,
  dismissPendingLocationTransfer,
  addFilesToStorage,
  pickAndAddNativeFiles,
  deleteStorageFile,
  readStorageFileText,
  parseRecipeFromStorageText,
  isBrowserDemoMode,
  type StorageFileEntry,
  type StorageLocationInfo,
  type AddStorageFilesResult
} from "../../domain/storage/recipeStorageService";
import { saveFileWithPrompt } from "../../domain/export/fileSaveService";
import { ChangeSaveLocationModal } from "./ChangeSaveLocationModal";
import { FolderIcon, SearchIcon, TrashIcon, DownloadIcon, FileTextIcon, XIcon } from "../../ui/icons";
import { Dialog } from "../../ui/Dialog";
import { Button, IconButton } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { SyncGuideModal } from "./SyncGuideModal";
import { StorageLocationHeader } from "./StorageLocationHeader";
import styles from "./StorageLocationModal.module.css";

export interface StorageLocationModalProps {
  recipes: Recipe[];
  onClose: () => void;
  onSyncFromStorage: () => Promise<void>;
  onFilesImported: (result: AddStorageFilesResult) => Promise<void>;
  onOpenRecipe: (recipeId: string) => void;
  onDeleteRecipeById?: (recipeId: string) => Promise<void>;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const StorageLocationModal: FC<StorageLocationModalProps> = ({
  recipes,
  onClose,
  onSyncFromStorage,
  onFilesImported,
  onOpenRecipe,
  onDeleteRecipeById
}): ReactElement => {
  const [info, setInfo] = useState<StorageLocationInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [query, setQuery] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [fileToDelete, setFileToDelete] = useState<StorageFileEntry | null>(null);
  const [showSyncGuide, setShowSyncGuide] = useState<boolean>(false);
  const [showChangeLocationModal, setShowChangeLocationModal] = useState<boolean>(false);
  const [removeOldAfterTransfer, setRemoveOldAfterTransfer] = useState<boolean>(false);
  const [isTransferring, setIsTransferring] = useState<boolean>(false);
  const browserDemo = isBrowserDemoMode();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadStorageInfo = async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);
    try {
      setInfo(await getStorageLocationInfo(recipes));
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to inspect storage folder");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStorageInfo();
  }, [recipes.length]);

  const filteredFiles = useMemo((): StorageFileEntry[] => {
    if (!info) return [];
    const q = query.trim().toLowerCase();
    if (!q) return info.files;
    return info.files.filter(
      (entry) =>
        entry.name.toLowerCase().includes(q) ||
        (entry.recipeTitle || "").toLowerCase().includes(q) ||
        entry.kind.toLowerCase().includes(q)
    );
  }, [info, query]);

  const handleOpenFolder = async (): Promise<void> => {
    setErrorMessage(null);
    const res = await openSystemStorageFolder();
    if (res.message) setStatusMessage(res.message);
    else if (res.storagePath) setStatusMessage(`Folder path: ${res.storagePath}`);
  };

  const handleChooseFolder = async (customPath?: string): Promise<void> => {
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await changeSaveLocation(customPath);
      if (res.requiresPrompt) {
        setShowChangeLocationModal(true);
        return;
      }
      if (res.ok && res.storagePath) {
        setStatusMessage(
          res.previousStoragePath
            ? `Save location changed to ${res.storagePath}. Use "Transfer Files from Old Location" to copy existing files.`
            : `Save location set to: ${res.storagePath}`
        );
        await loadStorageInfo();
      } else if (!res.canceled && res.error) {
        setErrorMessage(res.error);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTransferOldFiles = async (): Promise<void> => {
    setIsTransferring(true);
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await transferFilesFromOldLocation(recipes, removeOldAfterTransfer);
      if (!res.ok) {
        setErrorMessage(res.error || "Transfer failed");
        return;
      }
      setStatusMessage(`Transferred ${res.transferredCount} file(s) from ${res.fromPath || "old location"} to ${res.toPath || "new location"}.`);
      await onSyncFromStorage();
      await loadStorageInfo();
    } finally {
      setIsTransferring(false);
      setBusy(false);
    }
  };

  const handleRescan = async (): Promise<void> => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await onSyncFromStorage();
      await loadStorageInfo();
      setStatusMessage("Folder scanned and synced.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddResult = async (res: AddStorageFilesResult): Promise<void> => {
    await onFilesImported(res);
    await loadStorageInfo();
    if (res.errors.length > 0) setErrorMessage(res.errors.join("; "));
    else if (res.addedFiles.length > 0) {
      setStatusMessage(`Added ${res.addedFiles.length} file(s) (${res.importedRecipes.length} recipe(s) imported)`);
    }
  };

  const handlePickFilesClick = async (): Promise<void> => {
    setErrorMessage(null);
    const nativeRes = await pickAndAddNativeFiles();
    if (nativeRes !== null) {
      if (nativeRes.addedFiles.length > 0 || nativeRes.errors.length > 0) await handleAddResult(nativeRes);
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    try {
      await handleAddResult(await addFilesToStorage(Array.from(fileList)));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const handleDropFiles = async (e: DragEvent<HTMLDivElement>): Promise<void> => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer?.files;
    if (!dropped || dropped.length === 0) return;
    setBusy(true);
    try {
      await handleAddResult(await addFilesToStorage(Array.from(dropped)));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFileEntry = async (entry: StorageFileEntry): Promise<void> => {
    if (entry.recipeId && recipes.some((targetRecipe) => targetRecipe.id === entry.recipeId)) {
      onOpenRecipe(entry.recipeId);
      onClose();
      return;
    }
    const text = await readStorageFileText(entry.name);
    if (!text) {
      setErrorMessage(`Could not read ${entry.name}`);
      return;
    }
    try {
      const parsed = parseRecipeFromStorageText(entry.name, text);
      if (parsed.length > 0) {
        await onFilesImported({ addedFiles: [], importedRecipes: parsed, reviewCandidates: [], errors: [] });
        onOpenRecipe(parsed[0].id);
        onClose();
        return;
      }
      setStatusMessage(`${entry.name} is not a single recipe file.`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to parse file");
    }
  };

  const handleDownloadFile = async (entry: StorageFileEntry): Promise<void> => {
    const text = await readStorageFileText(entry.name);
    if (!text) {
      setErrorMessage(`Unable to read ${entry.name}`);
      return;
    }
    const saveRes = await saveFileWithPrompt({
      suggestedName: entry.name,
      mimeType: "application/json;charset=utf-8",
      data: text,
      description: "Recipe File",
      extensions: [".json"]
    });
    if (saveRes.ok) setStatusMessage(`Saved ${entry.name}`);
    else if (!saveRes.canceled && saveRes.error) setErrorMessage(saveRes.error);
  };

  const handleConfirmDeleteFile = async (): Promise<void> => {
    if (!fileToDelete) return;
    const target = fileToDelete;
    setFileToDelete(null);
    setBusy(true);
    try {
      const res = await deleteStorageFile(target.name);
      if (res.ok && target.recipeId && onDeleteRecipeById) await onDeleteRecipeById(target.recipeId);
      await loadStorageInfo();
      setStatusMessage(`Deleted ${target.name}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPath = async (explicitPath?: string): Promise<void> => {
    const pathToCopy = explicitPath ?? info?.storagePath;
    if (!pathToCopy) return;
    try {
      await navigator.clipboard.writeText(pathToCopy);
      setStatusMessage(explicitPath ? `Copied: ${pathToCopy}` : "Storage folder path copied.");
    } catch {
      setStatusMessage(pathToCopy);
    }
  };

  return (
    <>
      <Dialog
        isOpen
        onClose={onClose}
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <FolderIcon width={20} height={20} />
            Recipe Storage Location
          </span>
        }
        maxWidth={640}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
            <Button type="button" variant="secondary" data-testid="storage_modal.done_btn" onClick={onClose}>Done</Button>
          </div>
        }
      >
        <div className={styles.wrapper}>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            className="ui-sr-only"
            data-testid="storage_modal.file_input"
            aria-label="Add recipe files to storage"
            multiple
            accept=".json,.recipe.json,.zip,.openrecipebook.zip,.paprikarecipes,.txt,.md,.jsonld"
            onChange={(e): void => { void handleFileInputChange(e); }}
          />

          <StorageLocationHeader
            browserDemo={browserDemo}
            loading={loading}
            busy={busy}
            info={info}
            isDragging={isDragging}
            statusMessage={statusMessage}
            errorMessage={errorMessage}
            removeOldAfterTransfer={removeOldAfterTransfer}
            isTransferring={isTransferring}
            onChangeRemoveOld={setRemoveOldAfterTransfer}
            onOpenFolder={handleOpenFolder}
            onChooseFolder={handleChooseFolder}
            onCopyPath={handleCopyPath}
            onRescan={handleRescan}
            onOpenSyncGuide={(): void => setShowSyncGuide(true)}
            onDragOverChange={setIsDragging}
            onDropFiles={handleDropFiles}
            onPickFilesClick={handlePickFilesClick}
            onTransferOldFiles={handleTransferOldFiles}
            onDismissPendingTransfer={(): Promise<void> => dismissPendingLocationTransfer().then(loadStorageInfo)}
          />

          <div className={styles.filterRow}>
            <SearchIcon width={16} height={16} style={{ color: "var(--muted)", flexShrink: 0 }} />
            <input
              ref={searchInputRef}
              type="search"
              data-testid="storage_modal.search_input"
              value={query}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setQuery(e.target.value)}
              placeholder="Search files in storage folder..."
              className={styles.filterInput}
              aria-label="Search files in storage folder"
            />
            {query && (
              <IconButton size="sm" variant="ghost" icon={<XIcon width={14} height={14} />} aria-label="Clear file filter" onClick={(e): void => { // noqa: 67
                  e.stopPropagation();
                  setQuery("");
                }}
              />
            )}
          </div>

          <div className={styles.fileList}>
            {loading ? (
              <div className={styles.emptyState}>Reading files from storage folder...</div>
            ) : filteredFiles.length === 0 ? (
              <div className={styles.emptyState}>
                {info && info.files.length > 0
                  ? "No files matched your search."
                  : "No files in storage folder yet. Click Add Files above to import or add recipes."}
              </div>
            ) : (
              filteredFiles.map((entry) => (
                <div key={entry.name} className={styles.fileRow}>
                  <FileTextIcon width={18} height={18} style={{ color: "var(--accent)", flexShrink: 0 }} />
                  <div className={styles.fileInfo}>
                    <div className={styles.fileName} title={entry.name}>
                      {entry.recipeTitle ? `${entry.recipeTitle} (${entry.name})` : entry.name}
                    </div>
                    <div className={styles.fileMeta}>
                      <span className={styles.kindBadge}>{entry.kind}</span>
                      <span>{formatByteSize(entry.sizeBytes)}</span>
                      <span>{new Date(entry.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <div className={styles.fileActions}>
                    {(entry.kind === "recipe" || entry.kind === "text") && (
                      <>
                        <Button type="button" variant="secondary" size="sm" data-testid="storage_modal.open_file_btn" onClick={(): void => { void handleOpenFileEntry(entry); }}>
                          Open
                        </Button>
                        <IconButton variant="ghost" size="sm" icon={<DownloadIcon width={15} height={15} />} aria-label={`Export ${entry.name}`} onClick={(): void => { void handleDownloadFile(entry); }} />
                      </>
                    )}
                    {entry.kind !== "metadata" && (
                      <IconButton variant="ghost" size="sm" icon={<TrashIcon width={15} height={15} />} aria-label={`Delete ${entry.name}`} onClick={(): void => setFileToDelete(entry)} />
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Dialog>

      {fileToDelete && (
        <ConfirmDialog
          isOpen
          title="Delete Storage File"
          message={`Delete "${fileToDelete.name}" from disk storage?`}
          confirmLabel="Delete File"
          isDanger
          onConfirm={(): void => { void handleConfirmDeleteFile(); }}
          onCancel={(): void => setFileToDelete(null)}
        />
      )}

      {showSyncGuide && (
        <SyncGuideModal storagePath={info?.storagePath} initialTab={info?.platform === "android" ? "android" : "windows"} onClose={(): void => setShowSyncGuide(false)} />
      )}

      {showChangeLocationModal && (
        <ChangeSaveLocationModal currentPath={info?.storagePath || ""} onConfirmPath={handleChooseFolder} onClose={(): void => setShowChangeLocationModal(false)} />
      )}
    </>
  );
};
