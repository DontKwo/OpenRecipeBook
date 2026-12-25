import type { DragEvent, FC, ReactElement } from "react";
import type { StorageLocationInfo } from "../../domain/storage/recipeStorageService";
import { CopyIcon, FolderIcon, PlusIcon, SyncIcon } from "../../ui/icons";
import { Button } from "../../ui/Button";
import styles from "./StorageLocationModal.module.css";

interface StorageLocationHeaderProps {
  browserDemo: boolean;
  loading: boolean;
  busy: boolean;
  info: StorageLocationInfo | null;
  isDragging: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  removeOldAfterTransfer: boolean;
  isTransferring: boolean;
  onChangeRemoveOld: (v: boolean) => void;
  onOpenFolder: () => Promise<void>;
  onChooseFolder: (customPath?: string) => Promise<void>;
  onCopyPath: (path?: string) => Promise<void>;
  onRescan: () => Promise<void>;
  onOpenSyncGuide: () => void;
  onDragOverChange: (active: boolean) => void;
  onDropFiles: (e: DragEvent<HTMLDivElement>) => Promise<void>;
  onPickFilesClick: () => Promise<void>;
  onTransferOldFiles: () => Promise<void>;
  onDismissPendingTransfer: () => Promise<void>;
}

export const StorageLocationHeader: FC<StorageLocationHeaderProps> = ({
  browserDemo,
  loading,
  busy,
  info,
  isDragging,
  statusMessage,
  errorMessage,
  removeOldAfterTransfer,
  isTransferring,
  onChangeRemoveOld,
  onOpenFolder,
  onChooseFolder,
  onCopyPath,
  onRescan,
  onOpenSyncGuide,
  onDragOverChange,
  onDropFiles,
  onPickFilesClick,
  onTransferOldFiles,
  onDismissPendingTransfer
}): ReactElement => (
  <>
    <div className={styles.pathCard}>
      <span className={styles.pathLabel}>
        {browserDemo ? "Browser Web Storage" : info?.platform === "android" ? "Android Recipe Folder" : "Desktop Recipe Folder"}
      </span>
      <div className={styles.pathValue} data-testid="storage-path-value">
        {loading ? "Loading storage path..." : info?.storagePath || "Unavailable"}
      </div>
      <div className={styles.pathActions}>
        {info?.canOpenSystemFolder && (
          <Button type="button" variant="primary" size="sm" icon={<FolderIcon width={15} height={15} />} data-testid="storage_modal.open_folder_btn" onClick={(): void => { void onOpenFolder(); }}>
            Open Folder
          </Button>
        )}
        {info?.canChooseFolder && (
          <Button type="button" variant="secondary" size="sm" data-testid="storage_modal.change_location_btn" disabled={busy} onClick={(): void => { void onChooseFolder(); }}>
            Change Save Location...
          </Button>
        )}
        <Button type="button" variant="secondary" size="sm" icon={<CopyIcon width={14} height={14} />} data-testid="storage_modal.copy_path_btn" onClick={(): void => { void onCopyPath(); }}>
          Copy Path
        </Button>
        <Button type="button" variant="ghost" size="sm" data-testid="storage_modal.rescan_btn" disabled={busy} onClick={(): void => { void onRescan(); }}>
          Rescan
        </Button>
        <Button type="button" variant="secondary" size="sm" icon={<SyncIcon width={14} height={14} />} data-testid="storage_modal.sync_guide_btn" onClick={onOpenSyncGuide}>
          Sync Across Devices
        </Button>
      </div>
    </div>

    <div
      className={`${styles.dropZone} ${isDragging ? styles.dropZoneActive : ""}`.trim()}
      onDragOver={(e: DragEvent<HTMLDivElement>): void => {
        e.preventDefault();
        onDragOverChange(true);
      }}
      onDragLeave={(): void => onDragOverChange(false)}
      onDrop={(e: DragEvent<HTMLDivElement>): void => { void onDropFiles(e); }}
    >
      <div className={styles.dropText}>
        <span className={styles.dropTitle}>Add Recipe Files to Storage</span>
        <span className={styles.dropHint}>Supports .recipe.json, .json, .zip backups, .paprikarecipes, .txt, and .md</span>
      </div>
      <Button type="button" variant="primary" size="sm" disabled={busy} icon={<PlusIcon width={16} height={16} />} data-testid="storage_modal.add_files_btn" onClick={(): void => { void onPickFilesClick(); }}>
        Add Files
      </Button>
    </div>

    {statusMessage && <div className={styles.statusBanner}>{statusMessage}</div>}
    {errorMessage && <div className={styles.errorBanner}>{errorMessage}</div>}

    {info?.previousStoragePath && (
      <div
        data-testid="storage-modal-transfer-banner"
        style={{
          padding: "var(--px-10) var(--px-12)",
          borderRadius: "var(--radius-sm)",
          border: "var(--px-1) solid var(--accent)",
          background: "var(--surface-alt)",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          fontSize: "0.8125rem"
        }}
      >
        <div>
          <strong>Old location:</strong> <code>{info.previousStoragePath}</code>
          {typeof info.previousFileCount === "number" ? ` (${info.previousFileCount} file(s))` : ""}
        </div>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
          <input type="checkbox" data-testid="storage_modal.remove_old_checkbox" checked={removeOldAfterTransfer} onChange={(e): void => onChangeRemoveOld(e.target.checked)} />
          Remove files from old location after transfer
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button type="button" variant="primary" size="sm" data-testid="storage_modal.transfer_btn" disabled={busy || isTransferring} onClick={(): void => { void onTransferOldFiles(); }}>
            {isTransferring ? "Transferring..." : "Transfer Files from Old Location"}
          </Button>
          <Button type="button" variant="ghost" size="sm" data-testid="storage_modal.dismiss_transfer_btn" disabled={busy || isTransferring} onClick={(): void => { void onDismissPendingTransfer(); }}>
            Dismiss
          </Button>
        </div>
      </div>
    )}

    {info?.locationHistory && info.locationHistory.length > 0 && (
      <div
        data-testid="storage-modal-location-history"
        style={{
          padding: "var(--px-10) var(--px-12)",
          borderRadius: "var(--radius-sm)",
          border: "var(--px-1) solid var(--border)",
          background: "var(--surface-alt)",
          display: "flex",
          flexDirection: "column",
          gap: 6,
          fontSize: "0.8125rem"
        }}
      >
        <div style={{ fontWeight: 600, color: "var(--muted)" }}>Saved Location History ({info.locationHistory.length})</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {info.locationHistory.map((item) => (
            <div
              key={item.path}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "var(--px-4) var(--px-6)",
                borderRadius: "var(--radius-sm)",
                background: item.path === info.storagePath ? "color-mix(in srgb, var(--accent) 10%, var(--surface))" : "var(--surface)"
              }}
            >
              <code style={{ fontSize: "0.75rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {item.path}
                {item.path === info.storagePath ? " (Current)" : ""}
              </code>
              <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                <Button type="button" variant="ghost" size="sm" data-testid="storage_modal.history_copy_btn" onClick={(): void => { void onCopyPath(item.path); }}>
                  Copy
                </Button>
                {item.path !== info.storagePath && (
                  <Button type="button" variant="secondary" size="sm" data-testid="storage_modal.history_switch_btn" onClick={(): void => { void onChooseFolder(item.path); }}>
                    Switch
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    )}
  </>
);
