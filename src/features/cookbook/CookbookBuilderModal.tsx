import { useEffect, useMemo, useRef, useState, type FC, type ReactElement, type ChangeEvent } from "react";
import type { Recipe, Collection, DictionaryIngredient } from "../../domain/recipe/types";
import { generateCookbookHtml, generateCookbookMarkdown, generateCookbookText } from "../../domain/export/cookbookGenerator";
import type { CookbookLayoutOptions } from "../../domain/export/pdfLayoutTypes";
import { saveFileWithPrompt } from "../../domain/export/fileSaveService";
import { CloseIcon, PrinterIcon, DownloadIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { useToast } from "../../ui/Toast";
import { CookbookPreviewPane } from "./CookbookPreviewPane";
import { CookbookPdfPreview } from "./CookbookPdfPreview";
import { CookbookOptionsPane, type ExportFormat } from "./CookbookOptionsPane";
import { useCookbookPdf, type CookbookPdfRequest } from "./useCookbookPdf";
import styles from "./CookbookBuilderModal.module.css";

export interface CookbookBuilderModalProps {
  recipes: Recipe[];
  collections: Collection[];
  userIngredients?: DictionaryIngredient[];
  initialCollectionId?: string;
  initialRecipeId?: string;
  onClose: () => void;
}

const NO_USER_INGREDIENTS: DictionaryIngredient[] = [];

export const CookbookBuilderModal: FC<CookbookBuilderModalProps> = ({
  recipes, collections, userIngredients = NO_USER_INGREDIENTS, initialCollectionId, initialRecipeId, onClose
}): ReactElement => {
  const { showToast } = useToast();
  const dialogRef = useRef<HTMLDivElement>(null);
  const singleRecipe = recipes.find(({ id }): boolean => id === initialRecipeId);
  const initialCollection = collections.find(({ id }): boolean => id === initialCollectionId);
  const [singleMode, setSingleMode] = useState(Boolean(singleRecipe));
  const [mobileTab, setMobileTab] = useState<"preview" | "options">("preview");
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [busy, setBusy] = useState<"save" | "print" | null>(null);
  const [status, setStatus] = useState("");
  const [folderId, setFolderId] = useState(initialCollectionId || "all");
  const [filter, setFilter] = useState("");
  const [orderedIds, setOrderedIds] = useState<string[]>((): string[] =>
    singleRecipe ? [singleRecipe.id] : recipes.filter((recipe): boolean =>
      !initialCollectionId || recipe.collectionIds.includes(initialCollectionId)
    ).map(({ id }): string => id)
  );
  const [options, setOptions] = useState<CookbookLayoutOptions>((): CookbookLayoutOptions => ({
    title: singleRecipe?.title || (initialCollection ? initialCollection.name + " Cookbook" : "My Recipe Collection"),
    subtitle: "",
    author: "",
    includeCover: !singleRecipe,
    includeToc: !singleRecipe,
    includeNotes: true,
    includeNutrition: true,
    includePhotos: true,
    includeRatings: true,
    twoColumnLayout: true,
    pageBreakAfterRecipe: !singleRecipe,
    fontSize: "standard",
    nutritionPlacement: singleRecipe ? "inline" : "appendix"
  }));

  const changeOptions = (patch: Partial<CookbookLayoutOptions>): void => {
    setOptions((current): CookbookLayoutOptions => ({ ...current, ...patch }));
    setStatus("");
  };

  const byId = useMemo((): Map<string, Recipe> => new Map(recipes.map((recipe): [string, Recipe] => [recipe.id, recipe])), [recipes]);
  const selectedRecipes = useMemo((): Recipe[] => orderedIds.flatMap((id): Recipe[] => {
    const recipe = byId.get(id);
    return recipe ? [recipe] : [];
  }), [orderedIds, byId]);
  const selectedIds = useMemo((): Set<string> => new Set(orderedIds), [orderedIds]);
  const folderRecipes = recipes.filter((recipe): boolean => folderId === "all" || recipe.collectionIds.includes(folderId));
  const matchingIds = [...orderedIds, ...folderRecipes.filter(({ id }): boolean => !selectedIds.has(id)).map(({ id }): string => id)]
    .filter((id): boolean => Boolean(byId.get(id)?.title.toLowerCase().includes(filter.trim().toLowerCase())));
  const exportOptions = useMemo((): CookbookLayoutOptions => ({
    ...options,
    title: options.title.trim() || "Recipe Export",
    subtitle: options.subtitle.trim(),
    author: options.author.trim(),
    nutritionPlacement: format === "pdf" ? options.nutritionPlacement : "appendix"
  }), [options, format]);
  const pdfRequest = useMemo((): CookbookPdfRequest | null => {
    if (format !== "pdf" || !selectedRecipes.length) return null;
    return { recipes: selectedRecipes, options: exportOptions, userIngredients };
  }, [selectedRecipes, exportOptions, format, userIngredients]);
  const pdfResult = useCookbookPdf(pdfRequest);
  const pdf = pdfResult?.pdf;

  useEffect((): (() => void) => {
    const opener = document.activeElement;
    dialogRef.current?.focus();
    return (): void => { if (opener instanceof HTMLElement) opener.focus(); };
  }, []);

  useEffect((): (() => void) => {
    const handleDialogKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && !busy) {
        event.stopPropagation();
        onClose();
      }
      const dialog = dialogRef.current;
      if (event.key !== "Tab" || !dialog) return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>("button:not(:disabled), select:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], summary"))
        .filter((element): boolean => element.tabIndex >= 0 && element.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && (active === first || !controls.includes(active as HTMLElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !controls.includes(active as HTMLElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleDialogKey);
    return (): void => document.removeEventListener("keydown", handleDialogKey);
  }, [onClose, busy]);

  const changeFolder = (event: ChangeEvent<HTMLSelectElement>): void => {
    const id = event.target.value;
    setFolderId(id);
    setOrderedIds(recipes.filter((recipe): boolean => id === "all" || recipe.collectionIds.includes(id)).map((recipe): string => recipe.id));
    const collection = collections.find((item): boolean => item.id === id);
    changeOptions({ title: collection ? collection.name + " Cookbook" : "My Recipe Collection" });
  };

  const orderRecipes = (key: "title" | "courses" | "rating"): void => {
    const sorted = [...selectedRecipes].sort((left, right): number => {
      if (key === "rating") return right.rating - left.rating || left.title.localeCompare(right.title);
      if (key === "courses") return (left.courses[0] || "").localeCompare(right.courses[0] || "") || left.title.localeCompare(right.title);
      return left.title.localeCompare(right.title);
    });
    setOrderedIds(sorted.map(({ id }): string => id));
    setStatus("");
  };

  const moveRecipe = (index: number, direction: "up" | "down"): void => {
    const adjacent = index + (direction === "up" ? -1 : 1);
    if (adjacent < 0 || adjacent >= orderedIds.length) return;
    const reordered = [...orderedIds];
    [reordered[index], reordered[adjacent]] = [reordered[adjacent], reordered[index]];
    setOrderedIds(reordered);
    setStatus("");
  };

  const report = (message: string): void => {
    showToast(message);
    setStatus(message);
  };

  const save = async (): Promise<void> => {
    if (!selectedRecipes.length || (format === "pdf" && !pdf)) return;
    setBusy("save");
    setStatus("");
    try {
      const slug = exportOptions.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "recipe-export";
      const name = slug + (singleMode ? "" : "-cookbook") + "." + format;
      const data = format === "pdf" ? pdf!.bytes
        : format === "html" ? generateCookbookHtml(selectedRecipes, exportOptions, userIngredients, true)
        : format === "md" ? generateCookbookMarkdown(selectedRecipes, exportOptions, userIngredients)
        : generateCookbookText(selectedRecipes, exportOptions, userIngredients);
      const mimeTypes = { pdf: "application/pdf", html: "text/html", md: "text/markdown", txt: "text/plain" };
      const result = await saveFileWithPrompt({
        suggestedName: name,
        mimeType: mimeTypes[format],
        data,
        description: format === "pdf" ? "PDF document" : "Recipe export",
        extensions: ["." + format]
      });
      if (result.canceled) setStatus("Save canceled");
      else if (result.ok) report("Saved " + (result.savedPath || name));
      else report(result.error || "Unable to save the document");
    } catch (error: unknown) {
      report(error instanceof Error ? error.message : "Unable to save the document");
    } finally {
      setBusy(null);
    }
  };

  const print = async (): Promise<void> => {
    if (!pdf) return;
    setBusy("print");
    setStatus("");
    try {
      const { printCookbookPdf } = await import("./pdfReader");
      const result = await printCookbookPdf(exportOptions.title, pdf.document);
      if (!result.ok) report(result.error || "Unable to open the print dialog");
    } catch (error: unknown) {
      report(error instanceof Error ? error.message : "Unable to print the document");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={styles.backdrop + " ui-focus-scrim"} role="dialog" aria-modal="true" aria-labelledby="cookbook-export-title">
      <div className={styles.dialog} data-testid="print-studio-dialog" ref={dialogRef} tabIndex={-1}>
        <header className={styles.header}>
          <div className={styles.headerTitleWrap}>
            <span className={styles.headerIcon}><PrinterIcon width={20} height={20} /></span>
            <div>
              <h2 id="cookbook-export-title">{singleMode ? "Recipe export" : "Cookbook export"}</h2>
              <p>{singleMode ? singleRecipe?.title : selectedRecipes.length === 1 ? "1 recipe selected" : selectedRecipes.length + " recipes selected"}</p>
            </div>
          </div>
          <IconButton variant="ghost" data-testid="print_studio.close_btn" icon={<CloseIcon width={20} height={20} />} aria-label="Close export" onClick={onClose} disabled={busy !== null} />
        </header>

        <nav className={styles.mobileTabs} aria-label="Export view">
          <button type="button" data-testid="print_studio.tab_preview" aria-pressed={mobileTab === "preview"} onClick={(): void => setMobileTab("preview")}>Preview</button>
          <button type="button" data-testid="print_studio.tab_options" aria-pressed={mobileTab === "options"} onClick={(): void => setMobileTab("options")}>Options</button>
        </nav>

        <div className={styles.body}>
          <fieldset className={styles.optionsFrame + (mobileTab !== "options" ? " " + styles.paneHiddenMobile : "")} disabled={busy !== null} aria-label="Export options">
            <CookbookOptionsPane
              outputFormat={format}
              onChangeOutputFormat={(next): void => { setFormat(next); setStatus(""); }}
              singleMode={singleMode}
              onExpandToCookbook={(): void => {
                setSingleMode(false);
                setFolderId("all");
                setOrderedIds(recipes.map(({ id }): string => id));
                changeOptions({ title: "My Recipe Collection", includeCover: true, includeToc: true, pageBreakAfterRecipe: true, nutritionPlacement: "appendix" });
              }}
              recipes={recipes}
              collections={collections}
              activeFolderId={folderId}
              onFolderChange={changeFolder}
              selectedCount={selectedRecipes.length}
              onSortAlphabetical={(): void => orderRecipes("title")}
              onSortCourse={(): void => orderRecipes("courses")}
              onSortByRating={(): void => orderRecipes("rating")}
              onSelectAll={(): void => { setOrderedIds(folderRecipes.map(({ id }): string => id)); setStatus(""); }}
              onSelectNone={(): void => { setOrderedIds([]); setStatus(""); }}
              searchFilter={filter}
              onChangeSearchFilter={setFilter}
              visibleRecipeIds={matchingIds}
              orderedRecipeIds={orderedIds}
              selectedIds={selectedIds}
              onToggleRecipe={(id): void => {
                setOrderedIds((current): string[] => current.includes(id) ? current.filter((item): boolean => item !== id) : [...current, id]);
                setStatus("");
              }}
              onMoveRecipe={moveRecipe}
              options={options}
              onChange={changeOptions}
            />
          </fieldset>

          <div className={styles.previewColumn + (mobileTab !== "preview" ? " " + styles.paneHiddenMobile : "")} data-testid="print-studio-preview-pane">
            {selectedRecipes.length === 0 ? (
              <p className={styles.placeholder}>Select recipes in Options to create a preview.</p>
            ) : format === "pdf" ? (
              pdf ? <CookbookPdfPreview pdf={pdf} /> :
                <p className={styles.placeholder} role={pdfResult?.error ? "alert" : "status"}>
                  {pdfResult?.error ? "Couldn't open the PDF. " + pdfResult.error : "Preparing PDF..."}
                </p>
            ) : (
              <CookbookPreviewPane recipes={selectedRecipes} options={exportOptions} outputFormat={format} userIngredients={userIngredients} />
            )}
          </div>
        </div>

        <footer className={styles.footer}>
          <div className={styles.footerStatus} role="status" data-testid="print-studio-status">
            {status || (format === "pdf" && pdf ? pdf.layout.pages.length + (pdf.layout.pages.length === 1 ? " page" : " pages") + " / US Letter" : "")}
          </div>
          <div className={styles.footerActions}>
            {format === "pdf" && (
              <Button type="button" variant="secondary" data-testid="print_studio.print_btn" disabled={busy !== null || !pdf}
                icon={<PrinterIcon width={17} height={17} />} onClick={(): void => { void print(); }}>
                {busy === "print" ? "Printing..." : "Print"}
              </Button>
            )}
            <Button type="button" variant="primary" data-testid={`print_studio.save.${format}`}
              disabled={busy !== null || !selectedRecipes.length || (format === "pdf" && !pdf)}
              icon={<DownloadIcon width={17} height={17} />} onClick={(): void => { void save(); }}>
              {busy === "save" ? "Saving..." : "Save " + (format === "md" ? "Markdown" : format === "txt" ? "text" : format.toUpperCase())}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
};
