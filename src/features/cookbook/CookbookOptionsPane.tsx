import type { FC, ReactElement, ChangeEvent } from "react";
import type { Recipe, Collection } from "../../domain/recipe/types";
import type { CookbookLayoutOptions, PdfFontSection, PdfFontPreset } from "../../domain/export/pdfLayoutTypes";
import { PDF_FONT_SECTIONS, getPdfFontSize } from "../../domain/export/pdfLayoutTypes";
import { Button } from "../../ui/Button";
import { ChevronDown, ChevronUp } from "../../ui/icons";
import styles from "./CookbookBuilderModal.module.css";

export type ExportFormat = "pdf" | "html" | "md" | "txt";

export const EXPORT_FORMATS: ReadonlyArray<{ id: ExportFormat; label: string }> = [
  { id: "pdf", label: "PDF document" },
  { id: "html", label: "Web page (.html)" },
  { id: "md", label: "Markdown (.md)" },
  { id: "txt", label: "Plain text (.txt)" }
];

interface CookbookOptionsPaneProps {
  outputFormat: ExportFormat;
  onChangeOutputFormat: (format: ExportFormat) => void;
  singleMode: boolean;
  onExpandToCookbook: () => void;
  recipes: Recipe[];
  collections: Collection[];
  activeFolderId: string;
  onFolderChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  selectedCount: number;
  onSortAlphabetical: () => void;
  onSortCourse: () => void;
  onSortByRating: () => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  searchFilter: string;
  onChangeSearchFilter: (search: string) => void;
  visibleRecipeIds: string[];
  orderedRecipeIds: string[];
  selectedIds: Set<string>;
  onToggleRecipe: (id: string) => void;
  onMoveRecipe: (index: number, direction: "up" | "down") => void;
  options: CookbookLayoutOptions;
  onChange: (patch: Partial<CookbookLayoutOptions>) => void;
}

function OptionSwitch({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void }): ReactElement {
  return (
    <label className={styles.switchRow}>
      <span>{label}</span>
      <input type="checkbox" role="switch" data-testid={`print_studio.option.${id}`} checked={checked} onChange={(event): void => onChange(event.target.checked)} />
    </label>
  );
}

function LayoutGlyph({ sideBySide }: { sideBySide: boolean }): ReactElement {
  return <span aria-hidden="true" className={sideBySide ? styles.sideBySideGlyph : styles.stackedGlyph}><i /><i /></span>;
}

const FontInput: FC<{ section: PdfFontSection; label: string; value: number; min: number; max: number; onChange: (value: number) => void }> = ({
  section, label, value, min, max, onChange
}): ReactElement => (
  <label className={styles.fontRow}>
    {label}
    <span>
      <input
        key={value}
        data-testid={`print_studio.font.${section}`}
        className={styles.fieldInput}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        defaultValue={value}
        onWheel={(event): void => event.currentTarget.blur()}
        onKeyDown={(event): void => { if (event.key === "Enter") event.currentTarget.blur(); }}
        onBlur={(event): void => {
          const input = event.currentTarget;
          const next = input.valueAsNumber;
          const safe = Number.isFinite(next) ? Math.min(max, Math.max(min, Math.round(next))) : value;
          input.value = String(safe);
          if (safe !== value) onChange(safe);
        }}
      /> pt
    </span>
  </label>
);

export const CookbookOptionsPane: FC<CookbookOptionsPaneProps> = (props): ReactElement => {
  const { options, outputFormat, onChange, singleMode } = props;
  const pdf = outputFormat === "pdf";
  const rich = pdf || outputFormat === "html";
  const showCover = rich && !singleMode;
  const sizes = options.sectionFontSizes;
  const customFontSizes = pdf && Object.keys(sizes || {}).length > 0;
  const contentOptions: Array<{ key: "includePhotos" | "includeNotes" | "includeNutrition" | "includeRatings" | "includeCover" | "includeToc" | "pageBreakAfterRecipe"; id: string; label: string; visible: boolean }> = [
    { key: "includePhotos", id: "photos", label: "Recipe photos", visible: rich },
    { key: "includeNotes", id: "notes", label: "Cook's notes", visible: true },
    { key: "includeNutrition", id: "nutrition", label: "Nutrition", visible: true },
    { key: "includeRatings", id: "ratings", label: "Ratings", visible: true },
    { key: "includeCover", id: "cover", label: "Cover page", visible: showCover },
    { key: "includeToc", id: "toc", label: "Table of contents", visible: !singleMode },
    { key: "pageBreakAfterRecipe", id: "page_break", label: "Start each recipe on a new page", visible: showCover }
  ];

  return (
    <aside className={styles.optionsPane} data-testid="print-studio-options-pane" aria-label="Export settings">
      <div className={styles.settingsSection}>
        <label htmlFor="print_studio.format_select">File format</label>
        <select id="print_studio.format_select" data-testid="print_studio.format_select" className={styles.fieldInput} value={outputFormat}
          onChange={(event): void => props.onChangeOutputFormat(event.target.value as ExportFormat)}>
          {EXPORT_FORMATS.map(({ id, label }): ReactElement => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>

      {rich && (
        <section className={styles.settingsSection} aria-label="Recipe layout">
          <h3>Recipe layout</h3>
          <div className={styles.layoutChoices}>
            {([true, false] as const).map((sideBySide): ReactElement => (
              <button
                type="button"
                key={String(sideBySide)}
                data-testid={`print_studio.layout.${sideBySide ? "columns" : "stacked"}`}
                className={styles.layoutChoice}
                aria-pressed={options.twoColumnLayout === sideBySide}
                onClick={(): void => onChange({ twoColumnLayout: sideBySide })}
              >
                <LayoutGlyph sideBySide={sideBySide} />
                {sideBySide ? "Side by side" : "Stacked"}
              </button>
            ))}
          </div>
          <p className={styles.settingHint}>{options.twoColumnLayout ? "Ingredients on the left, directions on the right." : "Ingredients above directions, both at full width."}</p>
        </section>
      )}

      <section className={styles.settingsSection} aria-label="Export contents">
        <h3>Include in export</h3>
        <div className={styles.switchList}>
          {contentOptions.filter(({ visible }): boolean => visible).map(({ key, id, label }): ReactElement => (
            <OptionSwitch key={key} id={id} label={label} checked={Boolean(options[key])}
              onChange={(checked): void => onChange({ [key]: checked })} />
          ))}
        </div>
        {pdf && options.includeNutrition && (
          <label className={styles.secondaryField}>
            Nutrition placement
            <select className={styles.fieldInput} data-testid="print_studio.nutrition_placement" value={options.nutritionPlacement}
              onChange={(event): void => onChange({ nutritionPlacement: event.target.value as "inline" | "appendix" })}>
              <option value="inline">With each recipe</option>
              <option value="appendix">At the end of the document</option>
            </select>
          </label>
        )}
      </section>

      {rich && (
        <section className={styles.settingsSection} aria-label="Typography">
          <h3>Typography</h3>
          <label className={styles.secondaryField}>
            Size preset
            <select className={styles.fieldInput} data-testid="print_studio.font_size_select" value={customFontSizes ? "custom" : options.fontSize}
              onChange={(event): void => onChange({ fontSize: event.target.value as PdfFontPreset, sectionFontSizes: {} })}>
              <option value="compact">Small</option>
              <option value="standard">Medium</option>
              <option value="large">Large</option>
              {customFontSizes && <option value="custom" disabled>Custom</option>}
            </select>
          </label>
          {pdf && (
            <details className={styles.disclosure}>
              <summary>Sizes by section</summary>
              {PDF_FONT_SECTIONS.filter(({ id }): boolean =>
                (id !== "cover" || options.includeCover) && (id !== "contents" || options.includeToc) &&
                (id !== "notes" || options.includeNotes) && (id !== "nutrition" || options.includeNutrition)
              ).map(({ id, label, min, max }): ReactElement => (
                <FontInput key={id} section={id} label={label} min={min} max={max} value={getPdfFontSize(id, options.fontSize, sizes)}
                  onChange={(value): void => onChange({ sectionFontSizes: { ...sizes, [id]: value } })} />
              ))}
            </details>
          )}
        </section>
      )}

      <details className={styles.settingsSection + " " + styles.disclosure}>
        <summary>Document details</summary>
        <label className={styles.secondaryField}>
          Document title
          <input data-testid="print_studio.title_input" className={styles.fieldInput} value={options.title}
            onChange={(event): void => onChange({ title: event.target.value })} />
        </label>
        {(!rich || options.includeCover) && (
          <>
            <label className={styles.secondaryField}>
              Subtitle
              <input data-testid="print_studio.subtitle_input" className={styles.fieldInput} value={options.subtitle}
                onChange={(event): void => onChange({ subtitle: event.target.value })} />
            </label>
            <label className={styles.secondaryField}>
              Author
              <input data-testid="print_studio.author_input" className={styles.fieldInput} value={options.author}
                onChange={(event): void => onChange({ author: event.target.value })} />
            </label>
          </>
        )}
      </details>

      {singleMode ? (
        <Button type="button" variant="secondary" data-testid="print_studio.expand_cookbook_btn" onClick={props.onExpandToCookbook}>Add more recipes</Button>
      ) : (
        <details className={styles.settingsSection + " " + styles.disclosure}>
          <summary>Recipes ({props.selectedCount} selected)</summary>
          <label className={styles.secondaryField}>
            Collection
            <select className={styles.fieldInput} data-testid="print_studio.folder_select" value={props.activeFolderId} onChange={props.onFolderChange}>
              <option value="all">All recipes ({props.recipes.length})</option>
              {props.collections.map((collection): ReactElement => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
            </select>
          </label>
          <div className={styles.recipeTools}>
            <Button type="button" variant="secondary" size="sm" data-testid="print_studio.select_all" onClick={props.onSelectAll}>Select all</Button>
            <Button type="button" variant="secondary" size="sm" data-testid="print_studio.select_none" onClick={props.onSelectNone}>Deselect all</Button>
            <select className={styles.fieldInput} data-testid="print_studio.recipe_sort" aria-label="Sort recipes" value="" onChange={(event): void => {
              const handlers: Record<string, () => void> = { title: props.onSortAlphabetical, course: props.onSortCourse, rating: props.onSortByRating };
              handlers[event.target.value]?.();
            }}>
              <option value="" disabled>Sort</option>
              <option value="title">Title</option>
              <option value="course">Course</option>
              <option value="rating">Rating</option>
            </select>
          </div>
          <input className={styles.fieldInput} data-testid="print_studio.search_input" aria-label="Filter recipes" placeholder="Filter recipes"
            value={props.searchFilter} onChange={(event): void => props.onChangeSearchFilter(event.target.value)} />
          <div className={styles.recipeOrderList}>
            {props.visibleRecipeIds.map((id): ReactElement | null => {
              const recipe = props.recipes.find((item): boolean => item.id === id);
              if (!recipe) return null;
              const index = props.orderedRecipeIds.indexOf(id);
              return (
                <div className={styles.recipeRow} key={id}>
                  <label title={recipe.title}>
                    <input type="checkbox" data-testid="print_studio.recipe_checkbox" aria-label={"Include " + recipe.title}
                      checked={props.selectedIds.has(id)} onChange={(): void => props.onToggleRecipe(id)} />
                    {recipe.title}
                  </label>
                  {index >= 0 && (
                    <div className={styles.orderButtons}>
                      <button type="button" data-testid="print_studio.move_recipe_up" aria-label={"Move " + recipe.title + " up"} disabled={index === 0}
                        onClick={(): void => props.onMoveRecipe(index, "up")}><ChevronUp width={16} height={16} /></button>
                      <button type="button" data-testid="print_studio.move_recipe_down" aria-label={"Move " + recipe.title + " down"} disabled={index === props.orderedRecipeIds.length - 1}
                        onClick={(): void => props.onMoveRecipe(index, "down")}><ChevronDown width={16} height={16} /></button>
                    </div>
                  )}
                </div>
              );
            })}
            {!props.visibleRecipeIds.length && <p className={styles.settingHint}>No matching recipes.</p>}
          </div>
        </details>
      )}
    </aside>
  );
};
