export type SupportedLocale = "en" | "es";

export const SUPPORTED_LOCALES: Array<{ id: SupportedLocale; label: string }> = [
  { id: "en", label: "English" },
  { id: "es", label: "Español" }
];

const LOCALE_STORAGE_KEY = "orb_locale";

export const STRINGS = {
  en: {
    nav_recipes: "Recipes",
    nav_planner: "Meal Plan",
    nav_totals: "Ingredient Totals",
    nav_shopping: "Shopping List",
    nav_settings: "Settings",
    nav_new_recipe: "New Recipe",
    nav_quit_app: "Quit App",
    rail_planner: "Planner",
    rail_totals: "Totals",
    rail_shopping: "Shopping",
    settings_title: "Settings",
    settings_subtitle: "Application preferences, backups, and local storage.",
    settings_language: "Language",
    settings_language_help: "Choose your display language (community translations live in src/i18n/strings.ts).",
    settings_quit_desktop: "Quit OpenRecipeBook",
    first_run_title: "Welcome to OpenRecipeBook",
    first_run_message: "Your recipe folder is empty. Would you like to start with 20 sample recipes or start with an empty library?",
    first_run_load_samples: "Start with 20 Sample Recipes",
    first_run_start_empty: "Start Empty"
  },
  es: {
    nav_recipes: "Recetas",
    nav_planner: "Planificador",
    nav_totals: "Totales",
    nav_shopping: "Lista de compras",
    nav_settings: "Ajustes",
    nav_new_recipe: "Nueva receta",
    nav_quit_app: "Salir",
    rail_planner: "Plan",
    rail_totals: "Totales",
    rail_shopping: "Compras",
    settings_title: "Ajustes",
    settings_subtitle: "Preferencias, copias de seguridad y almacenamiento local.",
    settings_language: "Idioma",
    settings_language_help: "Elige el idioma de la interfaz (las traducciones están en src/i18n/strings.ts).",
    settings_quit_desktop: "Cerrar OpenRecipeBook",
    first_run_title: "Bienvenido a OpenRecipeBook",
    first_run_message: "Tu carpeta de recetas está vacía. ¿Quieres empezar con 20 recetas de ejemplo o con una biblioteca vacía?",
    first_run_load_samples: "Empezar con 20 recetas de ejemplo",
    first_run_start_empty: "Empezar vacía"
  }
} as const;

export type StringKey = keyof typeof STRINGS.en;

export function getSavedLocale(): SupportedLocale {
  if (typeof localStorage === "undefined") {
    return "en";
  }
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
  return saved === "es" ? "es" : "en";
}

export function setSavedLocale(locale: SupportedLocale): void {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  }
}

export function t(key: StringKey, locale: SupportedLocale = getSavedLocale()): string {
  const dict = STRINGS[locale] ?? STRINGS.en;
  return dict[key] ?? STRINGS.en[key];
}
