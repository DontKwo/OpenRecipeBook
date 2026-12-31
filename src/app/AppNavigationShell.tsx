import type { FC, ReactElement } from "react";
import { BRAND } from "../config/brand";
import { t, type SupportedLocale } from "../i18n/strings";
import {
  BookOpenIcon,
  CalculatorIcon,
  SettingsIcon,
  CalendarIcon,
  ShoppingCartIcon,
  PlusIcon
} from "../ui/icons";
import { Button } from "../ui/Button";
import type { ActiveTab } from "./useAppController";
import styles from "./AppShell.module.css";

interface AppNavigationShellProps {
  activeTab: ActiveTab;
  inactive: boolean;
  locale: SupportedLocale;
  isDraggingOver: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  onNewRecipe: () => void;
}

export const AppNavigationShell: FC<AppNavigationShellProps> = ({
  activeTab,
  inactive,
  locale,
  isDraggingOver,
  onSelectTab,
  onNewRecipe
}): ReactElement => {
  const inRecipes = activeTab === "library" || activeTab === "editor" || activeTab === "recipe-view";
  const quitApp =
    typeof window !== "undefined"
      ? (window as unknown as { nativeApi?: { quitApp?: () => Promise<unknown> } }).nativeApi?.quitApp
      : undefined;

  return (
    <>
      <aside className={styles.sidebar} inert={inactive}>
        <div className={styles.brand}>
          <img
            src="./icon.png"
            width={28}
            height={28}
            alt="OpenRecipeBook"
            style={{ borderRadius: "var(--px-6)", objectFit: "contain" }}
          />
          <span>{BRAND.appName}</span>
        </div>

        <Button
          type="button"
          variant="primary"
          data-testid="sidebar.new_recipe_btn"
          icon={<PlusIcon width={16} height={16} />}
          className={styles.newRecipeButton}
          onClick={onNewRecipe}
        >
          {t("nav_new_recipe", locale)}
        </Button>

        <nav className={styles.navItems} aria-label="Main Navigation">
          <button
            type="button"
            data-testid="sidebar.tab_library"
            aria-current={inRecipes ? "page" : undefined}
            className={`${styles.navButton} ${inRecipes ? styles.navButtonActive : ""}`.trim()}
            onClick={(): void => onSelectTab("library")}
          >
            <BookOpenIcon width={18} height={18} />
            <span>{t("nav_recipes", locale)}</span>
          </button>

          <button
            type="button"
            data-testid="sidebar.tab_planner"
            aria-current={activeTab === "planner" ? "page" : undefined}
            className={`${styles.navButton} ${activeTab === "planner" ? styles.navButtonActive : ""}`.trim()}
            onClick={(): void => onSelectTab("planner")}
          >
            <CalendarIcon width={18} height={18} />
            <span>{t("nav_planner", locale)}</span>
          </button>

          <button
            type="button"
            data-testid="sidebar.tab_totals"
            aria-current={activeTab === "totals" ? "page" : undefined}
            className={`${styles.navButton} ${activeTab === "totals" ? styles.navButtonActive : ""}`.trim()}
            onClick={(): void => onSelectTab("totals")}
          >
            <CalculatorIcon width={18} height={18} />
            <span>{t("nav_totals", locale)}</span>
          </button>

          <button
            type="button"
            data-testid="sidebar.tab_shopping"
            aria-current={activeTab === "shopping" ? "page" : undefined}
            className={`${styles.navButton} ${activeTab === "shopping" ? styles.navButtonActive : ""}`.trim()}
            onClick={(): void => onSelectTab("shopping")}
          >
            <ShoppingCartIcon width={18} height={18} />
            <span>{t("rail_shopping", locale)}</span>
          </button>

          <button
            type="button"
            data-testid="sidebar.tab_settings"
            aria-current={activeTab === "settings" ? "page" : undefined}
            className={`${styles.navButton} ${activeTab === "settings" ? styles.navButtonActive : ""}`.trim()}
            onClick={(): void => onSelectTab("settings")}
          >
            <SettingsIcon width={18} height={18} />
            <span>{t("nav_settings", locale)}</span>
          </button>

          {quitApp && (
            <button
              type="button"
              data-testid="sidebar.quit_btn"
              className={styles.navButton}
              onClick={(): void => {
                void quitApp();
              }}
            >
              <span>{t("nav_quit_app", locale)}</span>
            </button>
          )}

          {import.meta.env.DEV && (
            <button
              type="button"
              data-testid="sidebar.tab_gallery"
              className={`${styles.navButton} ${activeTab === "gallery" ? styles.navButtonActive : ""}`.trim()}
              onClick={(): void => onSelectTab("gallery")}
            >
              <span>Gallery (Dev)</span>
            </button>
          )}
        </nav>
      </aside>

      <aside className={styles.iconRail} inert={inactive}>
        <div className={styles.railBrand}>
          <img
            src="./icon.png"
            width={28}
            height={28}
            alt="OpenRecipeBook"
            style={{ borderRadius: "var(--px-6)", objectFit: "contain" }}
          />
        </div>

        <Button
          type="button"
          variant="primary"
          data-testid="rail.new_recipe_btn"
          icon={<PlusIcon width={18} height={18} />}
          onClick={onNewRecipe}
          aria-label="New Recipe"
          style={{ width: 44, height: 44, padding: 0, borderRadius: "50%" }}
        />

        <button
          type="button"
          data-testid="rail.tab_library"
          aria-current={inRecipes ? "page" : undefined}
          aria-label="Recipes"
          className={`${styles.railButton} ${inRecipes ? styles.railButtonActive : ""}`.trim()}
          onClick={(): void => onSelectTab("library")}
        >
          <BookOpenIcon width={20} height={20} />
          <span>Recipes</span>
        </button>

        <button
          type="button"
          data-testid="rail.tab_planner"
          aria-current={activeTab === "planner" ? "page" : undefined}
          aria-label="Meal Plan"
          className={`${styles.railButton} ${activeTab === "planner" ? styles.railButtonActive : ""}`.trim()}
          onClick={(): void => onSelectTab("planner")}
        >
          <CalendarIcon width={20} height={20} />
          <span>Planner</span>
        </button>

        <button
          type="button"
          data-testid="rail.tab_totals"
          aria-current={activeTab === "totals" ? "page" : undefined}
          aria-label="Ingredient Totals"
          className={`${styles.railButton} ${activeTab === "totals" ? styles.railButtonActive : ""}`.trim()}
          onClick={(): void => onSelectTab("totals")}
        >
          <CalculatorIcon width={20} height={20} />
          <span>Totals</span>
        </button>

        <button
          type="button"
          data-testid="rail.tab_shopping"
          aria-current={activeTab === "shopping" ? "page" : undefined}
          aria-label="Shopping"
          className={`${styles.railButton} ${activeTab === "shopping" ? styles.railButtonActive : ""}`.trim()}
          onClick={(): void => onSelectTab("shopping")}
        >
          <ShoppingCartIcon width={20} height={20} />
          <span>Shopping</span>
        </button>

        <button
          type="button"
          data-testid="rail.tab_settings"
          aria-current={activeTab === "settings" ? "page" : undefined}
          aria-label="Settings"
          className={`${styles.railButton} ${activeTab === "settings" ? styles.railButtonActive : ""}`.trim()}
          onClick={(): void => onSelectTab("settings")}
        >
          <SettingsIcon width={20} height={20} />
          <span>Settings</span>
        </button>
      </aside>

      {isDraggingOver && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "var(--black-a065, rgba(0, 0, 0, 0.5))",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: "var(--z-modal)",
            pointerEvents: "none"
          }}
        >
          <div
            style={{
              padding: "var(--space-8)",
              background: "var(--surface)",
              borderRadius: "var(--radius-lg)",
              border: "var(--px-2) dashed var(--accent)",
              textAlign: "center"
            }}
          >
            <h2 style={{ fontFamily: "var(--font-serif)", fontSize: "1.5rem", color: "var(--accent)", marginBottom: 6 }}>
              Drop Recipe File Here
            </h2>
            <p style={{ color: "var(--muted)", fontSize: "0.9375rem" }}>
              Drop .recipe.json, .openrecipebook.zip, Recipe Keeper .zip, or .paprikarecipes
            </p>
          </div>
        </div>
      )}
    </>
  );
};

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  inactive: boolean;
  onSelectTab: (tab: ActiveTab) => void;
}

export const MobileBottomNav: FC<MobileBottomNavProps> = ({ activeTab, inactive, onSelectTab }): ReactElement => (
  <nav className={styles.bottomTabBar} aria-label="Mobile Navigation" inert={inactive}>
    <button
      type="button"
      data-testid="mobile_nav.tab_library"
      aria-current={(activeTab === "library" || activeTab === "editor" || activeTab === "recipe-view") ? "page" : undefined}
      className={`${styles.tabButton} ${(activeTab === "library" || activeTab === "editor" || activeTab === "recipe-view") ? styles.tabButtonActive : ""}`.trim()}
      onClick={(): void => onSelectTab("library")}
    >
      <BookOpenIcon width={20} height={20} />
      <span>Recipes</span>
    </button>

    <button
      type="button"
      data-testid="mobile_nav.tab_planner"
      aria-current={activeTab === "planner" ? "page" : undefined}
      className={`${styles.tabButton} ${activeTab === "planner" ? styles.tabButtonActive : ""}`.trim()}
      onClick={(): void => onSelectTab("planner")}
    >
      <CalendarIcon width={20} height={20} />
      <span>Planner</span>
    </button>

    <button
      type="button"
      data-testid="mobile_nav.tab_totals"
      aria-current={activeTab === "totals" ? "page" : undefined}
      className={`${styles.tabButton} ${activeTab === "totals" ? styles.tabButtonActive : ""}`.trim()}
      onClick={(): void => onSelectTab("totals")}
    >
      <CalculatorIcon width={20} height={20} />
      <span>Totals</span>
    </button>

    <button
      type="button"
      data-testid="mobile_nav.tab_shopping"
      aria-current={activeTab === "shopping" ? "page" : undefined}
      className={`${styles.tabButton} ${activeTab === "shopping" ? styles.tabButtonActive : ""}`.trim()}
      onClick={(): void => onSelectTab("shopping")}
    >
      <ShoppingCartIcon width={20} height={20} />
      <span>Shopping</span>
    </button>

    <button
      type="button"
      data-testid="mobile_nav.tab_settings"
      aria-current={activeTab === "settings" ? "page" : undefined}
      className={`${styles.tabButton} ${activeTab === "settings" ? styles.tabButtonActive : ""}`.trim()}
      onClick={(): void => onSelectTab("settings")}
    >
      <SettingsIcon width={20} height={20} />
      <span>Settings</span>
    </button>
  </nav>
);
