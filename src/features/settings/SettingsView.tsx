import { useState, useEffect, useRef, type FC, type ReactElement, type ChangeEvent } from "react";
import type { Recipe } from "../../domain/recipe/types";
import { BRAND } from "../../config/brand";
import { SUPPORTED_LOCALES, t, type SupportedLocale } from "../../i18n/strings";
import { DEFAULT_ACCENT_HEX } from "../../styles/palette";
import { DownloadIcon, UploadIcon, TrashIcon, FolderIcon, SyncIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { SAMPLE_RECIPES } from "../../data/sampleRecipes";
import { selectSampleRecipeIds } from "../../domain/recipe/sampleSelection";
import { applyThemeAndAccent } from "../../styles/themeManager";
import { TRUSTED_CONVERSION_SOURCES } from "../../domain/scaling/customConversions";
import { UnitConversionsManagerModal } from "./UnitConversionsManagerModal";
import { SyncGuideModal } from "../storage/SyncGuideModal";
import { ChangeSaveLocationModal } from "../storage/ChangeSaveLocationModal";
import {
  getStorageLocationInfo,
  openSystemStorageFolder,
  changeSaveLocation,
  transferFilesFromOldLocation,
  dismissPendingLocationTransfer,
  isBrowserDemoMode,
  type StorageLocationInfo
} from "../../domain/storage/recipeStorageService";
import styles from "./SettingsView.module.css";

export interface SettingsViewProps {
  onExportFullBackup: () => void | Promise<void>;
  onRestoreFullBackup: (file: File) => void | Promise<void>;
  onImportRecipes?: (file: File) => void | Promise<void>;
  onOpenUserIngredients: () => void;
  onOpenStorageModal?: () => void;
  onSyncFromStorage?: () => Promise<void>;
  recipes?: Recipe[];
  recipeCount: number;
  trashedRecipes?: Recipe[];
  onRestoreRecipe?: (id: string) => void;
  onPermanentDeleteRecipe?: (id: string) => void;
  onEmptyTrash?: () => void;
  onRemoveSampleRecipes?: (sampleIds: string[]) => Promise<void> | void;
  locale?: SupportedLocale;
  onLocaleChange?: (locale: SupportedLocale) => void;
}

export const SettingsView: FC<SettingsViewProps> = ({
  onExportFullBackup,
  onRestoreFullBackup,
  onImportRecipes,
  onOpenUserIngredients,
  onOpenStorageModal,
  onSyncFromStorage,
  recipes = [],
  recipeCount,
  trashedRecipes = [],
  onRestoreRecipe,
  onPermanentDeleteRecipe,
  onEmptyTrash,
  onRemoveSampleRecipes,
  locale = "en",
  onLocaleChange
}): ReactElement => {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("orb_theme") || "system");
  const [accent, setAccent] = useState<string>(() => localStorage.getItem("accentTheme") || "sage");
  const [customColor, setCustomColor] = useState<string>(() => {
    const saved = localStorage.getItem("accentTheme") || "sage";
    return saved.startsWith("#") ? saved : DEFAULT_ACCENT_HEX;
  });
  const [showConversionsModal, setShowConversionsModal] = useState<boolean>(false);
  const [showSyncGuideModal, setShowSyncGuideModal] = useState<boolean>(false);
  const [showChangeLocationModal, setShowChangeLocationModal] = useState<boolean>(false);
  const [showRemoveSamplesConfirm, setShowRemoveSamplesConfirm] = useState<boolean>(false);
  const sampleIds = selectSampleRecipeIds(recipes, SAMPLE_RECIPES);
  const [storageInfo, setStorageInfo] = useState<StorageLocationInfo | null>(null);
  const [folderStatus, setFolderStatus] = useState<string | null>(null);
  const [removeOldAfterTransfer, setRemoveOldAfterTransfer] = useState<boolean>(false);
  const [isTransferring, setIsTransferring] = useState<boolean>(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const browserDemo = isBrowserDemoMode();

  const reloadStorageInfo = async (): Promise<void> => {
    try {
      const info = await getStorageLocationInfo(recipes);
      setStorageInfo(info);
    } catch {
      setStorageInfo(null);
    }
  };

  useEffect(() => {
    void reloadStorageInfo();
  }, [recipes]);

  const handleOpenSystemFolder = async (): Promise<void> => {
    const res = await openSystemStorageFolder();
    if (res.message) {
      setFolderStatus(res.message);
    } else if (res.storagePath) {
      setFolderStatus(`Save location: ${res.storagePath}`);
    }
  };

  const applyLocationChange = async (customPath?: string): Promise<void> => {
    const res = await changeSaveLocation(customPath);
    if (res.requiresPrompt) {
      setShowChangeLocationModal(true);
      return;
    }
    if (res.canceled) {
      return;
    }
    if (!res.ok) {
      setFolderStatus(res.error || "Unable to change save location.");
      return;
    }
    setFolderStatus(
      res.previousStoragePath
        ? `Save location changed to: ${res.storagePath}. Click "Transfer Files from Old Location" below to copy existing files.`
        : `Save location set to: ${res.storagePath}`
    );
    await reloadStorageInfo();
  };

  const handleTransferFromOldLocation = async (): Promise<void> => {
    setIsTransferring(true);
    try {
      const res = await transferFilesFromOldLocation(recipes, removeOldAfterTransfer);
      if (!res.ok) {
        setFolderStatus(res.error || "Failed to transfer files from old location.");
        return;
      }
      setFolderStatus(
        `Transferred ${res.transferredCount} file(s) from ${res.fromPath || "old location"} to ${res.toPath || "new location"}.`
      );
      if (onSyncFromStorage) {
        await onSyncFromStorage();
      }
      await reloadStorageInfo();
    } finally {
      setIsTransferring(false);
    }
  };

  const handleThemeChange = (newTheme: string): void => {
    setTheme(newTheme);
    localStorage.setItem("orb_theme", newTheme);
    applyThemeAndAccent(newTheme, accent);
  };

  const handleAccentChange = (newAccent: string): void => {
    setAccent(newAccent);
    localStorage.setItem("accentTheme", newAccent);
    applyThemeAndAccent(theme, newAccent);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (file) {
      void onRestoreFullBackup(file);
    }
    e.target.value = "";
  };

  const handleImportRecipesInput = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (file) {
      if (onImportRecipes) {
        void onImportRecipes(file);
      } else {
        void onRestoreFullBackup(file);
      }
    }
    e.target.value = "";
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t("settings_title", locale)}</h1>
        <p className={styles.subtitle}>
          {t("settings_subtitle", locale)}
        </p>
      </header>

      {/* Appearance & Language Section */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Appearance</h2>
        <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
          {["system", "light", "dark"].map((mode) => (
            <Button key={mode} type="button" variant={theme === mode ? "primary" : "secondary"} size="sm" data-testid="settings.theme_btn" data-theme-id={mode} onClick={(): void => handleThemeChange(mode)}>
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </Button>
          ))}
        </div>

        <div style={{ marginTop: "var(--space-3)" }}>
          <span style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: "var(--space-2)" }}>
            Accent Color
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
            {[
              { id: "sage", label: "Sage" },
              { id: "terracotta", label: "Terracotta" },
              { id: "slate", label: "Slate" },
              { id: "berry", label: "Berry" },
              { id: "ochre", label: "Ochre" }
            ].map((item) => (
              <Button key={item.id} type="button" variant={accent === item.id ? "primary" : "secondary"} size="sm" data-testid="settings.accent_btn" data-accent-id={item.id} onClick={(): void => handleAccentChange(item.id)}>
                {item.label}
              </Button>
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginTop: "var(--space-3)" }}>
            <span style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>Custom Color:</span>
            <input
              type="color"
              data-testid="settings.custom_color_input"
              value={customColor}
              aria-label="Custom color picker wheel"
              onChange={(colorEvent: ChangeEvent<HTMLInputElement>): void => {
                setCustomColor(colorEvent.target.value);
                handleAccentChange(colorEvent.target.value);
              }}
              style={{
                width: 32,
                height: 32,
                border: "none",
                borderRadius: "var(--radius-sm)",
                cursor: "pointer",
                background: "transparent",
                padding: 0
              }}
            />
            <input
              type="text"
              data-testid="settings.custom_hex_input"
              value={customColor}
              aria-label="Custom hex color code"
              onChange={(textEvent: ChangeEvent<HTMLInputElement>): void => {
                const nextHexColor = textEvent.target.value;
                setCustomColor(nextHexColor);
                if (/^#[0-9a-fA-F]{6}$/.test(nextHexColor)) {
                  handleAccentChange(nextHexColor);
                }
              }}
              placeholder={DEFAULT_ACCENT_HEX}
              style={{
                width: 85,
                padding: "var(--px-4) var(--px-8)",
                borderRadius: "var(--radius-sm)",
                border: "var(--px-1) solid var(--border)",
                background: "var(--surface)",
                color: "var(--text)",
                fontFamily: "var(--font-mono)",
                fontSize: "0.8125rem"
              }}
            />
          </div>

          {onLocaleChange && (
            <div style={{ marginTop: "var(--space-3)" }}>
              <span style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--muted)", marginBottom: "var(--space-2)" }}>
                {t("settings_language", locale)}
              </span>
              <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
                {SUPPORTED_LOCALES.map((entry) => (
                  <Button
                    key={entry.id}
                    type="button"
                    variant={locale === entry.id ? "primary" : "secondary"}
                    size="sm"
                    data-testid="settings.locale_btn"
                    data-locale-id={entry.id}
                    onClick={(): void => onLocaleChange(entry.id)}
                  >
                    {entry.label}
                  </Button>
                ))}
              </div>
              <p className={styles.sectionText} style={{ marginTop: "var(--space-2)" }}>
                {t("settings_language_help", locale)}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Recipe Save Location Section */}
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
            ? `${storageInfo.recipeFileCount ?? storageInfo.files.filter((f) => f.kind === "recipe").length} recipe file(s) in current save location`
            : ""}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
          <Button type="button" variant="primary" size="sm" data-testid="settings.change_save_location_btn" icon={<FolderIcon width={15} height={15} />} onClick={(): void => {
              void applyLocationChange();
            }}>
            Change Save Location
          </Button>
          {onOpenStorageModal && (
            <Button type="button" variant="secondary" size="sm" data-testid="settings.browse_storage_btn" icon={<FolderIcon width={15} height={15} />} onClick={onOpenStorageModal}>
              Browse & Add Recipe Files
            </Button>
          )}
          {storageInfo?.canOpenSystemFolder && (
            <Button type="button" variant="secondary" size="sm" data-testid="settings.open_folder_btn" onClick={(): void => {
                void handleOpenSystemFolder();
              }}>
              Open Folder Location
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" data-testid="settings.sync_guide_btn" icon={<SyncIcon width={15} height={15} />} onClick={(): void => setShowSyncGuideModal(true)}>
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
            <div style={{ fontSize: "0.875rem", fontWeight: 600 }}>
              Previous Save Location Detected
            </div>
            <div style={{ fontSize: "0.8125rem", color: "var(--muted)", wordBreak: "break-all" }}>
              Old location: <code>{storageInfo.previousStoragePath}</code>
              {typeof storageInfo.previousFileCount === "number"
                ? ` (${storageInfo.previousFileCount} file(s))`
                : ""}
            </div>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.8125rem", cursor: "pointer" }}>
              <input type="checkbox" data-testid="settings.transfer_remove_old_checkbox" checked={removeOldAfterTransfer} onChange={(e): void => setRemoveOldAfterTransfer(e.target.checked)} />
              Remove files from old location after transfer
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
              <Button type="button" variant="primary" size="sm" data-testid="settings.transfer_files_btn" disabled={isTransferring} onClick={(): void => {
                  setIsTransferring(true);
                  void handleTransferFromOldLocation();
                }}>
                {isTransferring ? "Transferring..." : "Transfer Files from Old Location"}
              </Button>
              <Button type="button" variant="ghost" size="sm" data-testid="settings.transfer_dismiss_btn" disabled={isTransferring} onClick={(): void => {
                  void dismissPendingLocationTransfer().then(reloadStorageInfo);
                }}>
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {folderStatus && (
          <div
            data-testid="settings-folder-status"
            style={{
              fontSize: "0.8125rem",
              color: "var(--accent)",
              lineHeight: 1.45,
              wordBreak: "break-word",
              overflowWrap: "anywhere",
              maxWidth: "100%"
            }}
          >
            {folderStatus}
          </div>
        )}

        {storageInfo?.locationHistory && storageInfo.locationHistory.length > 0 && (
          <div
            data-testid="settings-location-history"
            style={{
              marginTop: "var(--space-2)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-2)"
            }}
          >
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
                      <span style={{ marginLeft: 6, fontSize: "0.75rem", color: "var(--accent)", fontWeight: 600 }}>
                        (Current)
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <Button type="button" variant="ghost" size="sm" data-testid="settings.history_copy_path_btn" onClick={(): void => {
                        void navigator.clipboard?.writeText(entry.path);
                        setFolderStatus(`Copied path: ${entry.path}`);
                      }}>
                      Copy Path
                    </Button>
                    {entry.path !== storageInfo.storagePath && (
                      <Button type="button" variant="secondary" size="sm" data-testid="settings.history_switch_btn" onClick={(): void => {
                          void applyLocationChange(entry.path);
                        }}>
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

      {/* Backup and Restore */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Data Backup & Import</h2>
        <p className={styles.sectionText}>
          Export full zip backups of your recipes, folders, meal plans, and shopping lists, review differences before restoring a backup archive, or import collections from Paprika, Recipe Keeper, JSON, or text files.
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", marginTop: "var(--space-2)" }}>
          <Button type="button" variant="primary" data-testid="settings.export_backup_btn" onClick={(): void => {
              void onExportFullBackup();
            }}>
            <DownloadIcon width={16} height={16} /> Export Full Library (.zip)
          </Button>

          <input
            ref={restoreInputRef}
            data-testid="settings.restore_backup_input"
            aria-label="Restore library backup zip"
            type="file"
            accept=".zip,.openrecipebook.zip"
            onChange={handleFileInput}
            style={{ display: "none" }}
          />
          <Button type="button" variant="secondary" data-testid="settings.restore_backup_btn" onClick={(): void => restoreInputRef.current?.click()}>
            <UploadIcon width={16} height={16} /> Restore from Backup (.zip)
          </Button>

          <input
            ref={importInputRef}
            data-testid="settings.import_recipes_input"
            aria-label="Import recipes file"
            type="file"
            accept=".paprikarecipes,.zip,.openrecipebook.zip,.recipe.json,.json,.jsonld,.txt,.md"
            onChange={handleImportRecipesInput}
            style={{ display: "none" }}
          />
          <Button type="button" variant="secondary" data-testid="settings.import_recipes_btn" onClick={(): void => importInputRef.current?.click()}>
            <UploadIcon width={16} height={16} /> Import Paprika / Recipe Keeper / File
          </Button>
        </div>
      </section>

      {/* Unit Conversions & Citations Section */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Unit Conversions & Ingredient Densities</h2>
        <p className={styles.sectionText}>
          Volume and weight conversions follow NIST Handbook 44 and USDA FoodData Central standards. You can override, add, remove, and reset conversions.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
          <Button type="button" variant="secondary" data-testid="settings.manage_conversions_btn" onClick={(): void => setShowConversionsModal(true)}>
            Manage Unit Conversions & Densities
          </Button>
        </div>

        <details
          style={{
            marginTop: "var(--space-3)",
            padding: "var(--space-3)",
            borderRadius: "var(--radius-md)",
            border: "var(--px-1) solid var(--border)",
            background: "var(--surface-alt)"
          }}
        >
          <summary style={{ fontWeight: 600, fontSize: "0.875rem", cursor: "pointer", color: "var(--accent)" }}>
            View Trusted Online Conversion Sources & Citations
          </summary>
          <div style={{ marginTop: "var(--space-3)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            {TRUSTED_CONVERSION_SOURCES.map((source, sIdx: number) => (
              <div key={sIdx} style={{ fontSize: "0.8125rem", display: "flex", flexDirection: "column", gap: "var(--px-2)" }}>
                <div style={{ fontWeight: 600 }}>{source.name} ({source.organization})</div>
                <div style={{ color: "var(--muted)" }}>{source.scope}</div>
                <div style={{ fontSize: "0.75rem", color: "var(--text)" }}>{source.verifiedNotes}</div>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  data-testid="settings.citation_link"
                  style={{ color: "var(--accent)", wordBreak: "break-all", fontSize: "0.75rem" }}
                >
                  {source.url}
                </a>
              </div>
            ))}
          </div>
        </details>
      </section>

      {/* Dictionary Section */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>My Ingredients Dictionary</h2>
        <p className={styles.sectionText}>
          Manage custom ingredients, aisles, aliases, and density values used for autocomplete, shopping lists, and ingredient totals.
        </p>
        <div>
          <Button type="button" variant="secondary" data-testid="settings.manage_ingredients_btn" onClick={onOpenUserIngredients}>
            Manage Custom Ingredients
          </Button>
        </div>
      </section>

      {/* Trash Section (30-day retention) */}
      <section className={styles.section}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className={styles.sectionTitle} style={{ margin: 0 }}>
            Trash ({trashedRecipes.length})
          </h2>
          {trashedRecipes.length > 0 && onEmptyTrash && (
            <Button type="button" variant="danger" size="sm" data-testid="settings.empty_trash_btn" onClick={onEmptyTrash}>
              Empty Trash
            </Button>
          )}
        </div>
        <p className={styles.sectionText}>
          Deleted recipes remain in trash for 30 days before being automatically purged.
        </p>

        {trashedRecipes.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {trashedRecipes.map((r: Recipe) => (
              <div
                key={r.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "var(--px-8) var(--px-12)",
                  background: "var(--surface-alt)",
                  borderRadius: "var(--radius-sm)",
                  border: "var(--px-1) solid var(--border)"
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.9375rem" }}>{r.title}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                    Deleted {r.deletedAt ? new Date(r.deletedAt).toLocaleDateString() : "recently"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
                  {onRestoreRecipe && (
                    <Button type="button" variant="secondary" size="sm" data-testid="settings.restore_trash_btn" onClick={(): void => onRestoreRecipe(r.id)}>
                      Restore
                    </Button>
                  )}
                  {onPermanentDeleteRecipe && (
                    <IconButton
                      icon={<TrashIcon width={14} height={14} />}
                      aria-label={`Permanently delete ${r.title}`}
                      size="sm"
                      onClick={(): void => onPermanentDeleteRecipe(r.id)}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ color: "var(--muted)", fontSize: "0.875rem" }}>Trash is empty.</div>
        )}
      </section>

      {/* Storage & Library Stats */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Storage & Statistics</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", fontSize: "0.9375rem" }}>
          <div>
            <strong>Stored Recipes:</strong> {recipeCount}
          </div>
          <div>
            <strong>Storage Files:</strong> {storageInfo ? `${storageInfo.files.length} files on disk` : "Active"}
          </div>
          {sampleIds.length > 0 && onRemoveSampleRecipes && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <span>
                <strong>Sample recipes:</strong> {sampleIds.length}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="settings.remove_samples_btn"
                onClick={(): void => setShowRemoveSamplesConfirm(true)}
              >
                Remove sample recipes
              </Button>
            </div>
          )}
          <p className={styles.sectionText}>
            OpenRecipeBook is private and local-first on Windows, macOS, Linux and Android. Recipe files stay directly on your device without external servers or tracking.
          </p>
        </div>
      </section>

      {/* Desktop Keyboard Shortcuts (Hidden on touch devices) */}
      <section className={styles.keyboardSection}>
        <h2 className={styles.sectionTitle}>Keyboard Shortcuts (Desktop)</h2>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(var(--px-200), 1fr))", gap: "var(--space-2)" }}>
          <li>
            <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>/</kbd> Focus search
          </li>
          <li>
            <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>N</kbd> New recipe
          </li>
          <li>
            <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>E</kbd> Edit recipe
          </li>
          <li>
            <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>S</kbd> Cycle scale multiplier
          </li>
          <li>
            <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>C</kbd> Launch cook mode
          </li>
          <li>
            <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>Esc</kbd> Close view or editor
          </li>
          <li>
            <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>?</kbd> Toggle shortcuts help
          </li>
        </ul>
      </section>

      {/* About */}
      <section className={styles.section}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", marginBottom: "var(--space-3)" }}>
          <img
            src="./icon.png"
            width={56}
            height={56}
            alt="OpenRecipeBook Logo"
            style={{ borderRadius: "var(--px-10)", boxShadow: "var(--shadow-sm)", objectFit: "contain" }}
          />
          <div>
            <h2 className={styles.sectionTitle} style={{ margin: 0 }}>About {BRAND.appName}</h2>
            <p style={{ fontSize: "0.8125rem", color: "var(--muted)", margin: "var(--px-4) 0 0" }}>
              Package ID: <code>{BRAND.packageId}</code> · Version {__APP_VERSION__}
            </p>
          </div>
        </div>
        <p className={styles.sectionText}>
          {BRAND.tagline}. Free, local-first open-source cookbook under the MIT License.
        </p>
      </section>

      {showConversionsModal && (
        <UnitConversionsManagerModal
          onClose={(): void => setShowConversionsModal(false)}
        />
      )}

      {showSyncGuideModal && (
        <SyncGuideModal
          storagePath={storageInfo?.storagePath}
          initialTab={storageInfo?.platform === "android" ? "android" : "windows"}
          onClose={(): void => setShowSyncGuideModal(false)}
        />
      )}

      {showChangeLocationModal && (
        <ChangeSaveLocationModal
          currentPath={storageInfo?.storagePath || ""}
          onConfirmPath={async (nextPath: string): Promise<void> => {
            await applyLocationChange(nextPath);
          }}
          onClose={(): void => setShowChangeLocationModal(false)}
        />
      )}

      <ConfirmDialog
        isOpen={showRemoveSamplesConfirm}
        title="Remove sample recipes"
        message={`Move the ${sampleIds.length} built-in sample recipes to trash? Your own recipes are not touched. You can restore them from Trash for 30 days.`}
        confirmLabel="Move to Trash"
        cancelLabel="Cancel"
        isDanger={true}
        onConfirm={(): void => {
          setShowRemoveSamplesConfirm(false);
          if (onRemoveSampleRecipes && sampleIds.length > 0) {
            void onRemoveSampleRecipes(sampleIds);
          }
        }}
        onCancel={(): void => setShowRemoveSamplesConfirm(false)}
      />
    </div>
  );
};
