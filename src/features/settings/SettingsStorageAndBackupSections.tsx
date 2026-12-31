import type { ChangeEvent, FC, ReactElement, RefObject } from "react";
import type { StorageLocationInfo } from "../../domain/storage/recipeStorageService";
import { DownloadIcon, FolderIcon, SyncIcon, UploadIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import styles from "./SettingsView.module.css";

interface SettingsStorageAndBackupSectionsProps {
  browserDemo: boolean;
  storageInfo: StorageLocationInfo | null;
  folderStatus: string | null;
  removeOldAfterTransfer: boolean;
  isTransferring: boolean;
  onChangeRemoveOld: (v: boolean) => void;
  onApplyLocationChange: (customPath?: string) => Promise<void>;
  onOpenStorageModal?: () => void;
  onOpenSystemFolder: () => Promise<void>;
  onOpenSyncGuide: () => void;
  onTransferFromOldLocation: () => Promise<void>;
  onDismissPendingTransfer: () => Promise<void>;
  onCopyHistoryPath: (path: string) => void;
  onExportFullBackup: () => void | Promise<void>;
  restoreInputRef: RefObject<HTMLInputElement | null>;
  importInputRef: RefObject<HTMLInputElement | null>;
  onFileInput: (e: ChangeEvent<HTMLInputElement>) => void;
  onImportRecipesInput: (e: ChangeEvent<HTMLInputElement>) => void;
}

export const SettingsStorageAndBackupSections: FC<SettingsStorageAndBackupSectionsProps> = ({
  browserDemo,
  storageInfo,
  folderStatus,
  removeOldAfterTransfer,
  isTransferring,
  onChangeRemoveOld,
  onApplyLocationChange,
  onOpenStorageModal,
  onOpenSystemFolder,
  onOpenSyncGuide,
  onTransferFromOldLocation,
  onDismissPendingTransfer,
  onCopyHistoryPath,
  onExportFullBackup,
  restoreInputRef,
  importInputRef,
  onFileInput,
  onImportRecipesInput
}): ReactElement => (
  <>
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Recipe Save Location</h2>
      <p className={styles.sectionText}>
        {browserDemo
          ? "Recipes are stored locally in this browser's IndexedDB or a chosen folder. Choose a new save location anytime and transfer existing files over."
          : "Recipes are stored directly on your device as .recipe.json files, independent of browser cookies or cache."}
      </p>
      <div
        data-testid="settings-storage-path"
        style={{
          padding: "var(--space-3)",
          borderRadius: "var(--radius-md)",
          border: "var(--px-1) solid var(--border)",
          background: "var(--surface-alt)",
          fontFamily: "var(--font-mono)",
          fontSize: "0.8125rem",
          wordBreak: "break-word",
          overflowWrap: "anywhere",
          maxWidth: "100%"
        }}
      >
        {storageInfo ? storageInfo.storagePath : "Loading save location..."}
      </div>
      <div data-testid="settings-storage-file-count" style={{ fontSize: "0.875rem", color: "var(--muted)" }}>
        {storageInfo
          ? `${storageInfo.recipeFileCount ?? storageInfo.files.filter((fileEntry) => fileEntry.kind === "recipe").length} recipe file(s) in current save location`
          : ""}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
        <Button type="button" variant="primary" size="sm" data-testid="settings.change_save_location_btn" icon={<FolderIcon width={15} height={15} />} onClick={(): void => { void onApplyLocationChange(); }}>
          Change Save Location
        </Button>
        {onOpenStorageModal && (
          <Button type="button" variant="secondary" size="sm" data-testid="settings.browse_storage_btn" icon={<FolderIcon width={15} height={15} />} onClick={onOpenStorageModal}>
            Browse & Add Recipe Files
          </Button>
        )}
        {storageInfo?.canOpenSystemFolder && (
          <Button type="button" variant="secondary" size="sm" data-testid="settings.open_folder_btn" onClick={(): void => { void onOpenSystemFolder(); }}>
            Open Folder Location
          </Button>
        )}
        <Button type="button" variant="secondary" size="sm" data-testid="settings.sync_guide_btn" icon={<SyncIcon width={15} height={15} />} onClick={onOpenSyncGuide}>
          Sync Across Devices
        </Button>
      </div>

      {storageInfo?.previousStoragePath && (
        <div
          data-testid="settings-transfer-banner"
          style={{
            marginTop: "var(--space-2)",
            padding: "var(--space-3)",
            borderRadius: "var(--radius-md)",
            border: "var(--px-1) solid var(--accent)",
            background: "var(--surface-alt)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-2)"
          }}
        >
          <div style={{ fontSize: "0.875rem", fontWeight: 600 }}>Previous Save Location Detected</div>
          <div style={{ fontSize: "0.8125rem", color: "var(--muted)", wordBreak: "break-all" }}>
            Old location: <code>{storageInfo.previousStoragePath}</code>
            {typeof storageInfo.previousFileCount === "number" ? ` (${storageInfo.previousFileCount} file(s))` : ""}
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.8125rem", cursor: "pointer" }}>
            <input type="checkbox" data-testid="settings.transfer_remove_old_checkbox" checked={removeOldAfterTransfer} onChange={(e): void => onChangeRemoveOld(e.target.checked)} />
            Remove files from old location after transfer
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <Button type="button" variant="primary" size="sm" data-testid="settings.transfer_files_btn" disabled={isTransferring} onClick={(): void => { void onTransferFromOldLocation(); }}>
              {isTransferring ? "Transferring..." : "Transfer Files from Old Location"}
            </Button>
            <Button type="button" variant="ghost" size="sm" data-testid="settings.transfer_dismiss_btn" disabled={isTransferring} onClick={(): void => { void onDismissPendingTransfer(); }}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {folderStatus && (
        <div
          data-testid="settings-folder-status"
          style={{ fontSize: "0.8125rem", color: "var(--accent)", lineHeight: 1.45, wordBreak: "break-word", overflowWrap: "anywhere", maxWidth: "100%" }}
        >
          {folderStatus}
        </div>
      )}

      {storageInfo?.locationHistory && storageInfo.locationHistory.length > 0 && (
        <div data-testid="settings-location-history" style={{ marginTop: "var(--space-2)", display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
          <span style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)" }}>
            Saved Location History ({storageInfo.locationHistory.length})
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {storageInfo.locationHistory.map((entry) => (
              <div
                key={entry.path}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "var(--px-6) var(--px-10)",
                  borderRadius: "var(--radius-sm)",
                  background: entry.path === storageInfo.storagePath
                    ? "color-mix(in srgb, var(--accent) 10%, var(--surface-alt))"
                    : "var(--surface-alt)",
                  border: "var(--px-1) solid var(--border)",
                  fontSize: "0.8125rem",
                  gap: 8
                }}
              >
                <div style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  <code style={{ fontSize: "0.75rem" }}>{entry.path}</code>
                  {entry.path === storageInfo.storagePath && (
                    <span style={{ marginLeft: 6, fontSize: "0.75rem", color: "var(--accent)", fontWeight: 600 }}>(Current)</span>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  <Button type="button" variant="ghost" size="sm" data-testid="settings.history_copy_path_btn" onClick={(): void => onCopyHistoryPath(entry.path)}>
                    Copy Path
                  </Button>
                  {entry.path !== storageInfo.storagePath && (
                    <Button type="button" variant="secondary" size="sm" data-testid="settings.history_switch_btn" onClick={(): void => { void onApplyLocationChange(entry.path); }}>
                      Switch To
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>

    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Data Backup & Import</h2>
      <p className={styles.sectionText}>
        Export full zip backups of your recipes, folders, meal plans, and shopping lists, review differences before restoring a backup archive, or import collections from Paprika, Recipe Keeper, JSON, or text files.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", marginTop: "var(--space-2)" }}>
        <Button type="button" variant="primary" data-testid="settings.export_backup_btn" onClick={(): void => { void onExportFullBackup(); }}>
          <DownloadIcon width={16} height={16} /> Export Full Library (.zip)
        </Button>

        <input
          ref={restoreInputRef}
          data-testid="settings.restore_backup_input"
          aria-label="Restore library backup zip"
          type="file"
          hidden
          className="ui-sr-only"
          accept=".zip,.openrecipebook.zip"
          onChange={onFileInput}
        />
        <Button type="button" variant="secondary" data-testid="settings.restore_backup_btn" onClick={(): void => restoreInputRef.current?.click()}>
          <UploadIcon width={16} height={16} /> Restore from Backup (.zip)
        </Button>

        <input
          ref={importInputRef}
          data-testid="settings.import_recipes_input"
          aria-label="Import recipes file"
          type="file"
          hidden
          className="ui-sr-only"
          accept=".paprikarecipes,.zip,.openrecipebook.zip,.recipe.json,.json,.jsonld,.txt,.md"
          onChange={onImportRecipesInput}
        />
        <Button type="button" variant="secondary" data-testid="settings.import_recipes_btn" onClick={(): void => importInputRef.current?.click()}>
          <UploadIcon width={16} height={16} /> Import Paprika / Recipe Keeper / File
        </Button>
      </div>
    </section>
  </>
);
