import { useState, useEffect, useRef, type FC, type ReactElement, type ChangeEvent } from "react";
import type { Recipe } from "../../domain/recipe/types";
import { BRAND } from "../../config/brand";
import { t, type SupportedLocale } from "../../i18n/strings";
import { DEFAULT_ACCENT_HEX } from "../../styles/palette";
import { TrashIcon } from "../../ui/icons";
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
import { SettingsAppearanceSection } from "./SettingsAppearanceSection";
import { SettingsStorageAndBackupSections } from "./SettingsStorageAndBackupSections";
import styles from "./SettingsView.module.css";
import type { RecipeDisplayPreferences } from "../recipe-view/recipeDisplayPreferences";

export interface SettingsViewProps {
  recipeDisplay: RecipeDisplayPreferences;
  onRecipeDisplayChange: (next: RecipeDisplayPreferences) => void;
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
  recipeDisplay,
  onRecipeDisplayChange,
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
  const [confirmPermanentDeleteRecipe, setConfirmPermanentDeleteRecipe] = useState<Recipe | null>(null);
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
      setStorageInfo(await getStorageLocationInfo(recipes));
    } catch {
      setStorageInfo(null);
    }
  };

  useEffect(() => {
    void reloadStorageInfo();
  }, [recipes]);

  const handleOpenSystemFolder = async (): Promise<void> => {
    const res = await openSystemStorageFolder();
    if (res.message) setFolderStatus(res.message);
    else if (res.storagePath) setFolderStatus(`Save location: ${res.storagePath}`);
  };

  const applyLocationChange = async (customPath?: string): Promise<void> => {
    const res = await changeSaveLocation(customPath);
    if (res.requiresPrompt) {
      setShowChangeLocationModal(true);
      return;
    }
    if (res.canceled) return;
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
      setFolderStatus(`Transferred ${res.transferredCount} file(s) from ${res.fromPath || "old location"} to ${res.toPath || "new location"}.`);
      if (onSyncFromStorage) await onSyncFromStorage();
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
    if (file) void onRestoreFullBackup(file);
    e.target.value = "";
  };

  const handleImportRecipesInput = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (file) {
      if (onImportRecipes) void onImportRecipes(file);
      else void onRestoreFullBackup(file);
    }
    e.target.value = "";
  };

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t("settings_title", locale)}</h1>
        <p className={styles.subtitle}>{t("settings_subtitle", locale)}</p>
      </header>

      <section className={styles.section} aria-labelledby="recipe-display-heading">
        <h2 className={styles.sectionTitle} id="recipe-display-heading">Recipe display</h2>
        <p className={styles.sectionText}>Choose what to show when you open a recipe.</p>
          <label className={styles.preferenceRow}>
            <span><strong>Recipe photo</strong><small id="recipe-display-photo-hint">Show the photo at the top when available.</small></span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Recipe photo"
              aria-describedby="recipe-display-photo-hint"
              data-testid="settings.recipe_photo_switch"
              checked={recipeDisplay.showPhoto}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                onRecipeDisplayChange({ ...recipeDisplay, showPhoto: event.target.checked })
              }
            />
          </label>
          <label className={styles.preferenceRow}>
            <span><strong>Nutrition facts</strong><small id="recipe-display-nutrition-hint">Show serving size and nutrition at the bottom.</small></span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Nutrition facts"
              aria-describedby="recipe-display-nutrition-hint"
              data-testid="settings.recipe_nutrition_switch"
              checked={recipeDisplay.showNutrition}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                onRecipeDisplayChange({ ...recipeDisplay, showNutrition: event.target.checked })
              }
            />
          </label>
      </section>

      <SettingsAppearanceSection
        theme={theme}
        accent={accent}
        customColor={customColor}
        onThemeChange={handleThemeChange}
        onAccentChange={handleAccentChange}
        onCustomColorChange={setCustomColor}
        locale={locale}
        onLocaleChange={onLocaleChange}
      />

      <SettingsStorageAndBackupSections
        browserDemo={browserDemo}
        storageInfo={storageInfo}
        folderStatus={folderStatus}
        removeOldAfterTransfer={removeOldAfterTransfer}
        isTransferring={isTransferring}
        onChangeRemoveOld={setRemoveOldAfterTransfer}
        onApplyLocationChange={applyLocationChange}
        onOpenStorageModal={onOpenStorageModal}
        onOpenSystemFolder={handleOpenSystemFolder}
        onOpenSyncGuide={(): void => setShowSyncGuideModal(true)}
        onTransferFromOldLocation={handleTransferFromOldLocation}
        onDismissPendingTransfer={(): Promise<void> => dismissPendingLocationTransfer().then(reloadStorageInfo)}
        onCopyHistoryPath={(p): void => {
          void navigator.clipboard?.writeText(p);
          setFolderStatus(`Copied path: ${p}`);
        }}
        onExportFullBackup={onExportFullBackup}
        restoreInputRef={restoreInputRef}
        importInputRef={importInputRef}
        onFileInput={handleFileInput}
        onImportRecipesInput={handleImportRecipesInput}
      />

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

        <details style={{ marginTop: "var(--space-3)", padding: "var(--space-3)", borderRadius: "var(--radius-md)", border: "var(--px-1) solid var(--border)", background: "var(--surface-alt)" }}>
          <summary style={{ fontWeight: 600, fontSize: "0.875rem", cursor: "pointer", color: "var(--accent)" }}>
            View Trusted Online Conversion Sources & Citations
          </summary>
          <div style={{ marginTop: "var(--space-3)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            {TRUSTED_CONVERSION_SOURCES.map((source, sIdx: number) => (
              <div key={sIdx} style={{ fontSize: "0.8125rem", display: "flex", flexDirection: "column", gap: "var(--px-2)" }}>
                <div style={{ fontWeight: 600 }}>{source.name} ({source.organization})</div>
                <div style={{ color: "var(--muted)" }}>{source.scope}</div>
                <div style={{ fontSize: "0.75rem", color: "var(--text)" }}>{source.verifiedNotes}</div>
                <a href={source.url} target="_blank" rel="noreferrer noopener" data-testid="settings.citation_link" style={{ color: "var(--accent)", wordBreak: "break-all", fontSize: "0.75rem" }}>
                  {source.url}
                </a>
              </div>
            ))}
          </div>
        </details>
      </section>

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

      <section className={styles.section}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className={styles.sectionTitle} style={{ margin: 0 }}>Trash ({trashedRecipes.length})</h2>
          {trashedRecipes.length > 0 && onEmptyTrash && (
            <Button type="button" variant="danger" size="sm" data-testid="settings.empty_trash_btn" onClick={onEmptyTrash}>
              Empty Trash
            </Button>
          )}
        </div>
        <p className={styles.sectionText}>Deleted recipes remain in trash for 30 days before being automatically purged.</p>

        {trashedRecipes.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {trashedRecipes.map((trashedRecipe: Recipe) => (
              <div
                key={trashedRecipe.id}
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
                  <div style={{ fontWeight: 600, fontSize: "0.9375rem" }}>{trashedRecipe.title}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                    Deleted {trashedRecipe.deletedAt ? new Date(trashedRecipe.deletedAt).toLocaleDateString() : "recently"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
                  {onRestoreRecipe && (
                    <Button type="button" variant="secondary" size="sm" data-testid="settings.restore_trash_btn" onClick={(): void => onRestoreRecipe(trashedRecipe.id)}>
                      Restore
                    </Button>
                  )}
                  {onPermanentDeleteRecipe && (
                    // Opens confirmation dialog before invoking permanent deletion.
                    <IconButton
                      icon={<TrashIcon width={14} height={14} />}
                      aria-label={`Confirm permanent delete for ${trashedRecipe.title}`}
                      size="sm"
                      onClick={(): void => setConfirmPermanentDeleteRecipe(trashedRecipe)}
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

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Storage & Statistics</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", fontSize: "0.9375rem" }}>
          <div><strong>Stored Recipes:</strong> {recipeCount}</div>
          <div><strong>Storage Files:</strong> {storageInfo ? `${storageInfo.files.length} files on disk` : "Active"}</div>
          {sampleIds.length > 0 && onRemoveSampleRecipes && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-2)", flexWrap: "wrap" }}>
              <span><strong>Sample recipes:</strong> {sampleIds.length}</span>
              <Button type="button" variant="secondary" size="sm" data-testid="settings.remove_samples_btn" onClick={(): void => setShowRemoveSamplesConfirm(true)}>
                Remove sample recipes
              </Button>
            </div>
          )}
          <p className={styles.sectionText}>
            OpenRecipeBook is private and local-first on Windows, macOS, Linux and Android. Recipe files stay directly on your device without external servers or tracking.
          </p>
        </div>
      </section>

      <section className={styles.keyboardSection}>
        <h2 className={styles.sectionTitle}>Keyboard Shortcuts (Desktop)</h2>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(var(--px-200), 1fr))", gap: "var(--space-2)" }}>
          {[
            { key: "/", desc: "Focus search" },
            { key: "N", desc: "New recipe" },
            { key: "E", desc: "Edit recipe" },
            { key: "S", desc: "Cycle scale multiplier" },
            { key: "C", desc: "Launch cook mode" },
            { key: "Esc", desc: "Close view or editor" },
            { key: "?", desc: "Toggle shortcuts help" }
          ].map((item) => (
            <li key={item.key}>
              <kbd style={{ background: "var(--surface-alt)", padding: "var(--px-2) var(--px-8)", borderRadius: "var(--px-4)", border: "var(--px-1) solid var(--border)", fontFamily: "var(--font-mono)" }}>
                {item.key}
              </kbd>{" "}
              {item.desc}
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", marginBottom: "var(--space-3)" }}>
          <img src="./icon.png" width={56} height={56} alt="OpenRecipeBook Logo" style={{ borderRadius: "var(--px-10)", boxShadow: "var(--shadow-sm)", objectFit: "contain" }} />
          <div>
            <h2 className={styles.sectionTitle} style={{ margin: 0 }}>About {BRAND.appName}</h2>
            <p style={{ fontSize: "0.8125rem", color: "var(--muted)", margin: "var(--px-4) 0 0" }}>
              Package ID: <code>{BRAND.packageId}</code> · Version {__APP_VERSION__}
            </p>
          </div>
        </div>
        <p className={styles.sectionText}>{BRAND.tagline}. Free, local-first open-source cookbook under the MIT License.</p>
      </section>

      {showConversionsModal && <UnitConversionsManagerModal onClose={(): void => setShowConversionsModal(false)} />}
      {showSyncGuideModal && (
        <SyncGuideModal storagePath={storageInfo?.storagePath} initialTab={storageInfo?.platform === "android" ? "android" : "windows"} onClose={(): void => setShowSyncGuideModal(false)} />
      )}
      {showChangeLocationModal && (
        <ChangeSaveLocationModal currentPath={storageInfo?.storagePath || ""} onConfirmPath={applyLocationChange} onClose={(): void => setShowChangeLocationModal(false)} />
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
          if (onRemoveSampleRecipes && sampleIds.length > 0) void onRemoveSampleRecipes(sampleIds);
        }}
        onCancel={(): void => setShowRemoveSamplesConfirm(false)}
      />
      <ConfirmDialog
        isOpen={Boolean(confirmPermanentDeleteRecipe)}
        title="Delete recipe permanently"
        message={`Permanently delete "${confirmPermanentDeleteRecipe?.title || "this recipe"}"? This cannot be undone.`}
        confirmLabel="Delete Permanently"
        cancelLabel="Cancel"
        isDanger={true}
        onConfirm={(): void => {
          const target = confirmPermanentDeleteRecipe;
          setConfirmPermanentDeleteRecipe(null);
          if (target && onPermanentDeleteRecipe) onPermanentDeleteRecipe(target.id);
        }}
        onCancel={(): void => setConfirmPermanentDeleteRecipe(null)}
      />
    </div>
  );
};
