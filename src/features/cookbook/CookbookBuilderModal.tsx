import {
  useState,
  useMemo,
  useRef,
  useEffect,
  type FC,
  type ReactElement,
  type ChangeEvent
} from "react";
import type { Recipe, Collection, DictionaryIngredient } from "../../domain/recipe/types";
import {
  generateCookbookHtml,
  generateCookbookMarkdown,
  generateCookbookText,
  printCookbookDocument,
  type CookbookOptions
} from "../../domain/export/cookbookGenerator";
import { generateCookbookPdfAsync } from "../../domain/export/pdfGenerator";
import type { OutputFormat } from "../../domain/export/pdfLayout";
import { saveFileWithPrompt } from "../../domain/export/fileSaveService";
import { CloseIcon, PrinterIcon, DownloadIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Menu } from "../../ui/Menu";
import { useToast } from "../../ui/Toast";
import { CookbookPreviewPane } from "./CookbookPreviewPane";
import { CookbookOptionsPane } from "./CookbookOptionsPane";
import styles from "./CookbookBuilderModal.module.css";

export interface CookbookBuilderModalProps {
  recipes: Recipe[];
  collections: Collection[];
  userIngredients?: DictionaryIngredient[];
  initialCollectionId?: string;
  initialRecipeId?: string;
  onClose: () => void;
}

type StudioTab = "preview" | "options";

const FORMAT_OPTIONS: Array<{ id: OutputFormat; label: string }> = [
  { id: "pdf", label: "PDF (.pdf)" },
  { id: "print", label: "Print Sheet" },
  { id: "html", label: "HTML (.html)" },
  { id: "md", label: "Markdown (.md)" },
  { id: "txt", label: "Text (.txt)" }
];

export const CookbookBuilderModal: FC<CookbookBuilderModalProps> = ({
  recipes,
  collections,
  userIngredients = [],
  initialCollectionId,
  initialRecipeId,
  onClose
}): ReactElement => {
  const { showToast } = useToast();

  const initialSingle = Boolean(initialRecipeId);
  const singleRecipe = useMemo(
    () => (initialRecipeId ? recipes.find((r) => r.id === initialRecipeId) : undefined),
    [recipes, initialRecipeId]
  );
  const initialFolder = collections.find((c) => c.id === initialCollectionId);

  const [expandedToCookbook, setExpandedToCookbook] = useState<boolean>(false);
  const singleMode = initialSingle && !expandedToCookbook;
  const [mobileTab, setMobileTab] = useState<StudioTab>("preview");
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("pdf");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);

  const [activeFolderId, setActiveFolderId] = useState<string>(
    initialRecipeId ? "single" : initialCollectionId || "all"
  );
  const [bookTitle, setBookTitle] = useState<string>(() => {
    if (singleRecipe) return singleRecipe.title;
    if (initialFolder) return `${initialFolder.name} Cookbook`;
    return "My Recipe Collection";
  });
  const [bookSubtitle, setBookSubtitle] = useState<string>(() => {
    if (singleRecipe) return singleRecipe.description || "";
    return "Favorite kitchen recipes and traditions";
  });
  const [bookAuthor, setBookAuthor] = useState<string>("The Home Chef");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (initialRecipeId) return new Set([initialRecipeId]);
    if (initialCollectionId) {
      const folderRecs = recipes.filter((r) => r.collectionIds?.includes(initialCollectionId));
      return new Set(folderRecs.map((r) => r.id));
    }
    return new Set(recipes.map((r) => r.id));
  });

  const [orderedRecipeIds, setOrderedRecipeIds] = useState<string[]>(() => {
    if (initialRecipeId) return [initialRecipeId];
    if (initialCollectionId) {
      return recipes
        .filter((r) => r.collectionIds?.includes(initialCollectionId))
        .map((r) => r.id);
    }
    return recipes.map((r) => r.id);
  });

  const [includeCover, setIncludeCover] = useState<boolean>(!initialSingle);
  const [includeToc, setIncludeToc] = useState<boolean>(!initialSingle);
  const [includeNotes, setIncludeNotes] = useState<boolean>(true);
  const [includeNutrition, setIncludeNutrition] = useState<boolean>(true);
  const [includeRatings, setIncludeRatings] = useState<boolean>(true);
  const [includePhotos, setIncludePhotos] = useState<boolean>(true);
  const [twoColumnLayout, setTwoColumnLayout] = useState<boolean>(true);
  const [pageBreakAfterRecipe, setPageBreakAfterRecipe] = useState<boolean>(!initialSingle);
  const [fontSize, setFontSize] = useState<"compact" | "standard" | "large">("standard");
  const [searchFilter, setSearchFilter] = useState<string>("");

  const handleFolderChange = (e: ChangeEvent<HTMLSelectElement>): void => {
    const fId = e.target.value;
    setActiveFolderId(fId);

    if (fId === "all") {
      setBookTitle("My Recipe Collection");
      const allIds = recipes.map((r) => r.id);
      setSelectedIds(new Set(allIds));
      setOrderedRecipeIds(allIds);
      showToast(`Selected all ${recipes.length} recipes`);
      return;
    }
    const folder = collections.find((c) => c.id === fId);
    if (folder) {
      setBookTitle(`${folder.name} Cookbook`);
      const fIds = recipes.filter((r) => r.collectionIds?.includes(fId)).map((r) => r.id);
      setSelectedIds(new Set(fIds));
      setOrderedRecipeIds(fIds);
      showToast(`Selected ${fIds.length} recipes from "${folder.name}"`);
    }
  };

  const toggleRecipe = (id: string): void => {
    const nextSet = new Set(selectedIds);
    if (nextSet.has(id)) {
      nextSet.delete(id);
      setOrderedRecipeIds((prev) => prev.filter((rId) => rId !== id));
    } else {
      nextSet.add(id);
      setOrderedRecipeIds((prev) => [...prev, id]);
    }
    setSelectedIds(nextSet);
  };

  const selectAll = (): void => {
    const allIds = recipes.map((r) => r.id);
    setSelectedIds(new Set(allIds));
    setOrderedRecipeIds(allIds);
  };

  const selectNone = (): void => {
    setSelectedIds(new Set());
    setOrderedRecipeIds([]);
  };

  const previewScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect((): void => {
    if (previewScrollRef.current) previewScrollRef.current.scrollTop = 0;
  }, [outputFormat]);

  const moveRecipe = (index: number, direction: "up" | "down"): void => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= orderedRecipeIds.length) return;
    const next = [...orderedRecipeIds];
    const swappedRecipeId = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = swappedRecipeId;
    setOrderedRecipeIds(next);
  };

  const sortAlphabetical = (): void => {
    const sorted = [...orderedRecipeIds].sort((aId, bId) => {
      const a = recipes.find((r) => r.id === aId)?.title || "";
      const b = recipes.find((r) => r.id === bId)?.title || "";
      return a.localeCompare(b);
    });
    setOrderedRecipeIds(sorted);
    showToast("Sorted recipes A-Z");
  };

  const sortCourse = (): void => {
    const sorted = [...orderedRecipeIds].sort((aId, bId) => {
      const a = recipes.find((r) => r.id === aId)?.courses[0] || "Z";
      const b = recipes.find((r) => r.id === bId)?.courses[0] || "Z";
      return a.localeCompare(b);
    });
    setOrderedRecipeIds(sorted);
    showToast("Sorted recipes by course");
  };

  const sortByRating = (): void => {
    const sorted = [...orderedRecipeIds].sort((aId, bId) => {
      const recA = recipes.find((r) => r.id === aId);
      const recB = recipes.find((r) => r.id === bId);
      const diff = (recB?.rating || 0) - (recA?.rating || 0);
      if (diff !== 0) return diff;
      return (recA?.title || "").localeCompare(recB?.title || "");
    });
    setOrderedRecipeIds(sorted);
    showToast("Sorted recipes by highest rating");
  };

  const selectedRecipes: Recipe[] = useMemo(() => {
    const recipeMap = new Map(recipes.map((r) => [r.id, r]));
    const list: Recipe[] = [];
    for (const id of orderedRecipeIds) {
      if (selectedIds.has(id)) {
        const found = recipeMap.get(id);
        if (found) list.push(found);
      }
    }
    return list;
  }, [recipes, orderedRecipeIds, selectedIds]);

  const currentOptions: CookbookOptions = useMemo(
    () => ({
      title: bookTitle.trim() || "My Cookbook",
      subtitle: bookSubtitle.trim(),
      author: bookAuthor.trim(),
      includeCover,
      includeToc,
      includeNotes,
      includeNutrition,
      includePhotos,
      includeRatings,
      twoColumnLayout,
      pageBreakAfterRecipe,
      fontSize
    }),
    [bookTitle, bookSubtitle, bookAuthor, includeCover, includeToc, includeNotes, includeNutrition, includePhotos, includeRatings, twoColumnLayout, pageBreakAfterRecipe, fontSize]
  );

  const fileSlug = currentOptions.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "openrecipebook";

  const handlePrint = async (): Promise<void> => {
    if (selectedRecipes.length === 0) {
      showToast("Select at least 1 recipe to print");
      return;
    }
    setBusyAction("print");
    try {
      const res = await printCookbookDocument(selectedRecipes, currentOptions, userIngredients);
      if (res.ok) {
        setActionStatus(`Print dialog opened (${res.method})`);
        showToast("Print dialog opened");
      } else {
        const msg = res.error || "Unable to open print dialog";
        setActionStatus(msg);
        showToast(msg);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePdf = async (): Promise<void> => {
    if (selectedRecipes.length === 0) {
      showToast("Select at least 1 recipe to save as PDF");
      return;
    }
    setBusyAction("pdf");
    try {
      const { bytes } = await generateCookbookPdfAsync(selectedRecipes, currentOptions, userIngredients);
      const suggestedName = singleMode ? `${fileSlug}.pdf` : `${fileSlug}-cookbook.pdf`;
      const res = await saveFileWithPrompt({
        suggestedName,
        mimeType: "application/pdf",
        data: bytes,
        description: "PDF Document",
        extensions: [".pdf"]
      });
      if (res.canceled) {
        setActionStatus("PDF save canceled");
        return;
      }
      if (!res.ok) {
        const msg = res.error || "Could not save PDF";
        setActionStatus(msg);
        showToast(msg);
        return;
      }
      const msg = `Saved PDF: ${res.savedPath || suggestedName}`;
      setActionStatus(msg);
      showToast(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveFormat = async (format: "html" | "md" | "txt"): Promise<void> => {
    if (selectedRecipes.length === 0) {
      showToast("Select at least 1 recipe to save");
      return;
    }
    setBusyAction(format);
    try {
      const content =
        format === "html"
          ? generateCookbookHtml(selectedRecipes, currentOptions, userIngredients, true)
          : format === "md"
            ? generateCookbookMarkdown(selectedRecipes, currentOptions, userIngredients)
            : generateCookbookText(selectedRecipes, currentOptions, userIngredients);
      const mimeType =
        format === "html"
          ? "text/html;charset=utf-8"
          : format === "md"
            ? "text/markdown;charset=utf-8"
            : "text/plain;charset=utf-8";
      const description =
        format === "html" ? "HTML Document" : format === "md" ? "Markdown File" : "Plain Text File";
      const suggestedName = singleMode ? `${fileSlug}.${format}` : `${fileSlug}-cookbook.${format}`;
      const res = await saveFileWithPrompt({
        suggestedName,
        mimeType,
        data: content,
        description,
        extensions: [`.${format}`]
      });
      if (res.canceled) {
        setActionStatus(`Save .${format} canceled`);
        return;
      }
      if (!res.ok) {
        const msg = res.error || `Could not save .${format}`;
        setActionStatus(msg);
        showToast(msg);
        return;
      }
      const msg = `Saved .${format}: ${res.savedPath || suggestedName}`;
      setActionStatus(msg);
      showToast(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const cycleFontSize = (): void => {
    setFontSize((prev) => (prev === "standard" ? "large" : prev === "large" ? "compact" : "standard"));
  };

  const visibleRecipeIds = useMemo(() => {
    if (!searchFilter.trim()) return orderedRecipeIds;
    const q = searchFilter.toLowerCase().trim();
    return orderedRecipeIds.filter((rId) => {
      const r = recipes.find((item) => item.id === rId);
      return r && r.title.toLowerCase().includes(q);
    });
  }, [orderedRecipeIds, recipes, searchFilter]);

  return (
    <div className={`${styles.backdrop} ui-focus-scrim`} role="dialog" aria-modal="true" aria-label="Print & Cookbook Studio">
      <div className={`${styles.dialog} ui-mask-reveal`} data-testid="print-studio-dialog">
        <div className={styles.header}>
          <div className={styles.headerTitleWrap}>
            <PrinterIcon width={20} height={20} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <h2 className={styles.headerTitle}>{singleMode ? "Print & Save Recipe" : "Print & Cookbook Studio"}</h2>
              <div className={styles.headerSub}>Exact format preview with Nutrition Appendix links and native printing</div>
            </div>
          </div>

          <IconButton variant="ghost" size="sm" data-testid="print_studio.close_btn" icon={<CloseIcon width={18} height={18} />} aria-label="Close" onClick={onClose} />
        </div>

        <div className={styles.mobileTabs} role="tablist" aria-label="Print Studio Sections">
          <button
            type="button"
            role="tab"
            data-testid="print_studio.tab_preview"
            aria-selected={mobileTab === "preview"}
            className={`${styles.mobileTabBtn} ${mobileTab === "preview" ? styles.mobileTabBtnActive : ""}`.trim()}
            onClick={(): void => setMobileTab("preview")}
          >
            Preview ({selectedRecipes.length})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="print_studio.tab_options"
            aria-selected={mobileTab === "options"}
            className={`${styles.mobileTabBtn} ${mobileTab === "options" ? styles.mobileTabBtnActive : ""}`.trim()}
            onClick={(): void => setMobileTab("options")}
          >
            {singleMode ? "Options" : "Options & Recipes"}
          </button>
        </div>

        <div className={styles.body}>
          <CookbookOptionsPane
            outputFormat={outputFormat}
            onChangeOutputFormat={setOutputFormat}
            formatOptions={FORMAT_OPTIONS}
            singleMode={singleMode}
            onExpandToCookbook={(): void => {
              setExpandedToCookbook(true);
              setActiveFolderId("all");
              setBookTitle("My Recipe Collection");
              const allIds = recipes.map((r) => r.id);
              setSelectedIds(new Set(allIds));
              setOrderedRecipeIds(allIds);
              setIncludeCover(true);
              setIncludeToc(true);
              setPageBreakAfterRecipe(true);
            }}
            mobileHidden={mobileTab !== "options"}
            recipes={recipes}
            collections={collections}
            activeFolderId={activeFolderId}
            onFolderChange={handleFolderChange}
            selectedCount={selectedRecipes.length}
            onSortAlphabetical={sortAlphabetical}
            onSortCourse={sortCourse}
            onSortByRating={sortByRating}
            onSelectAll={selectAll}
            onSelectNone={selectNone}
            searchFilter={searchFilter}
            onChangeSearchFilter={setSearchFilter}
            visibleRecipeIds={visibleRecipeIds}
            orderedRecipeIds={orderedRecipeIds}
            selectedIds={selectedIds}
            onToggleRecipe={toggleRecipe}
            onMoveRecipe={moveRecipe}
            bookTitle={bookTitle}
            onChangeBookTitle={setBookTitle}
            bookSubtitle={bookSubtitle}
            onChangeBookSubtitle={setBookSubtitle}
            bookAuthor={bookAuthor}
            onChangeBookAuthor={setBookAuthor}
            includeCover={includeCover}
            onChangeIncludeCover={setIncludeCover}
            includeToc={includeToc}
            onChangeIncludeToc={setIncludeToc}
            includePhotos={includePhotos}
            onChangeIncludePhotos={setIncludePhotos}
            includeNotes={includeNotes}
            onChangeIncludeNotes={setIncludeNotes}
            includeRatings={includeRatings}
            onChangeIncludeRatings={setIncludeRatings}
            includeNutrition={includeNutrition}
            onChangeIncludeNutrition={setIncludeNutrition}
            twoColumnLayout={twoColumnLayout}
            onChangeTwoColumnLayout={setTwoColumnLayout}
            pageBreakAfterRecipe={pageBreakAfterRecipe}
            onChangePageBreakAfterRecipe={setPageBreakAfterRecipe}
            fontSize={fontSize}
            onChangeFontSize={setFontSize}
          />

          <div
            data-testid="print-studio-preview-pane"
            className={`${styles.previewColumn} ${mobileTab !== "preview" ? styles.paneHiddenMobile : ""}`.trim()}
          >
            <div className={styles.quickOptionsBar} data-testid="print-quick-options">
              {FORMAT_OPTIONS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  data-testid="print_studio.quick_format_btn"
                  data-format={fmt.id}
                  className={`${styles.quickChip} ${outputFormat === fmt.id ? styles.quickChipActive : ""}`.trim()}
                  onClick={(): void => setOutputFormat(fmt.id)}
                >
                  {fmt.id.toUpperCase()}
                </button>
              ))}
              {!singleMode && (
                <>
                  <button
                    type="button"
                    data-testid="print_studio.quick_opt_cover"
                    className={`${styles.quickChip} ${includeCover ? styles.quickChipActive : ""}`.trim()}
                    onClick={(): void => setIncludeCover((v) => !v)}
                  >
                    Cover
                  </button>
                  <button
                    type="button"
                    data-testid="print_studio.quick_opt_toc"
                    className={`${styles.quickChip} ${includeToc ? styles.quickChipActive : ""}`.trim()}
                    onClick={(): void => setIncludeToc((v) => !v)}
                  >
                    TOC
                  </button>
                </>
              )}
              <button type="button" data-testid="print_studio.quick_opt_photos" className={`${styles.quickChip} ${includePhotos ? styles.quickChipActive : ""}`.trim()} onClick={(): void => setIncludePhotos((v) => !v)}>
                Photos
              </button>
              <button type="button" data-testid="print_studio.quick_opt_notes" className={`${styles.quickChip} ${includeNotes ? styles.quickChipActive : ""}`.trim()} onClick={(): void => setIncludeNotes((v) => !v)}>
                Notes
              </button>
              <button type="button" data-testid="print_studio.quick_opt_ratings" className={`${styles.quickChip} ${includeRatings ? styles.quickChipActive : ""}`.trim()} onClick={(): void => setIncludeRatings((v) => !v)}>
                Ratings
              </button>
              <button type="button" data-testid="print_studio.quick_opt_nutrition" className={`${styles.quickChip} ${includeNutrition ? styles.quickChipActive : ""}`.trim()} onClick={(): void => setIncludeNutrition((v) => !v)}>
                Nutrition
              </button>
              <button type="button" data-testid="print_studio.quick_opt_columns" className={`${styles.quickChip} ${twoColumnLayout ? styles.quickChipActive : ""}`.trim()} onClick={(): void => setTwoColumnLayout((v) => !v)}>
                {twoColumnLayout ? "2-Col" : "1-Col"}
              </button>
              <button type="button" data-testid="print_studio.quick_opt_font" className={styles.quickChip} onClick={cycleFontSize}>
                Font: {fontSize}
              </button>
            </div>

            <div ref={previewScrollRef} className={styles.previewScroll}>
              <CookbookPreviewPane
                recipes={selectedRecipes}
                options={currentOptions}
                outputFormat={outputFormat}
                userIngredients={userIngredients}
              />
            </div>
          </div>
        </div>

        <div className={styles.footer}>
          <div className={styles.footerStatus} data-testid="print-studio-status">
            {actionStatus || `${selectedRecipes.length} recipe(s) ready (${outputFormat.toUpperCase()})`}
          </div>
          <div className={styles.footerActions}>
            <Button
              type="button"
              variant={outputFormat === "print" ? "primary" : "secondary"}
              size="sm"
              data-testid="print_studio.print_btn"
              disabled={busyAction !== null}
              icon={<PrinterIcon width={16} height={16} />}
              onClick={(): void => {
                void handlePrint();
              }}
            >
              {busyAction === "print" ? "Printing..." : `Print (${selectedRecipes.length})`}
            </Button>

            <Button
              type="button"
              variant={outputFormat === "pdf" ? "primary" : "secondary"}
              size="sm"
              data-testid="print_studio.save_pdf_btn"
              disabled={busyAction !== null}
              icon={<DownloadIcon width={15} height={15} />}
              onClick={(): void => {
                void handleSavePdf();
              }}
            >
              {busyAction === "pdf" ? "Saving..." : "Save PDF"}
            </Button>

            <Menu
              ariaLabel="Save Formats"
              trigger={
                <Button
                  type="button"
                  variant={outputFormat === "html" || outputFormat === "md" || outputFormat === "txt" ? "primary" : "secondary"}
                  size="sm"
                  data-testid="print_studio.save_as_btn"
                  disabled={busyAction !== null}
                >
                  Save As
                </Button>
              }
              items={[
                {
                  id: "save-html",
                  testId: "print_studio.save_html_btn",
                  label: "Save HTML (.html)",
                  disabled: busyAction !== null,
                  onClick: (): void => {
                    void handleSaveFormat("html");
                  }
                },
                {
                  id: "save-md",
                  testId: "print_studio.save_md_btn",
                  label: "Save Markdown (.md)",
                  disabled: busyAction !== null,
                  onClick: (): void => {
                    void handleSaveFormat("md");
                  }
                },
                {
                  id: "save-txt",
                  testId: "print_studio.save_txt_btn",
                  label: "Save Text (.txt)",
                  disabled: busyAction !== null,
                  onClick: (): void => {
                    void handleSaveFormat("txt");
                  }
                }
              ]}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
