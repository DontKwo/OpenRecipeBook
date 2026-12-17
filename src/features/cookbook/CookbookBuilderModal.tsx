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
import {
  CloseIcon,
  PrinterIcon,
  DownloadIcon,
  ChevronUp,
  ChevronDown,
  StarIcon
} from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Menu } from "../../ui/Menu";
import { useToast } from "../../ui/Toast";
import { CookbookPreviewPane } from "./CookbookPreviewPane";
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
    if (initialRecipeId) {
      return new Set([initialRecipeId]);
    }
    if (initialCollectionId) {
      const folderRecs = recipes.filter((r) => r.collectionIds?.includes(initialCollectionId));
      return new Set(folderRecs.map((r) => r.id));
    }
    return new Set(recipes.map((r) => r.id));
  });

  const [orderedRecipeIds, setOrderedRecipeIds] = useState<string[]>(() => {
    if (initialRecipeId) {
      return [initialRecipeId];
    }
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
    } else {
      const folder = collections.find((c) => c.id === fId);
      if (folder) {
        setBookTitle(`${folder.name} Cookbook`);
        const folderRecs = recipes.filter((r) => r.collectionIds?.includes(fId));
        const fIds = folderRecs.map((r) => r.id);
        setSelectedIds(new Set(fIds));
        setOrderedRecipeIds(fIds);
        showToast(`Selected ${fIds.length} recipes from "${folder.name}"`);
      }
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
    if (previewScrollRef.current) {
      previewScrollRef.current.scrollTop = 0;
    }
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
    [
      bookTitle,
      bookSubtitle,
      bookAuthor,
      includeCover,
      includeToc,
      includeNotes,
      includeNutrition,
      includePhotos,
      includeRatings,
      twoColumnLayout,
      pageBreakAfterRecipe,
      fontSize
    ]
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
      let content = "";
      let mimeType = "";
      let ext = "";
      let description = "";

      if (format === "html") {
        content = generateCookbookHtml(selectedRecipes, currentOptions, userIngredients, true);
        mimeType = "text/html;charset=utf-8";
        ext = "html";
        description = "HTML Document";
      } else if (format === "md") {
        content = generateCookbookMarkdown(selectedRecipes, currentOptions, userIngredients);
        mimeType = "text/markdown;charset=utf-8";
        ext = "md";
        description = "Markdown File";
      } else {
        content = generateCookbookText(selectedRecipes, currentOptions, userIngredients);
        mimeType = "text/plain;charset=utf-8";
        ext = "txt";
        description = "Plain Text File";
      }

      const suggestedName = singleMode ? `${fileSlug}.${ext}` : `${fileSlug}-cookbook.${ext}`;
      const res = await saveFileWithPrompt({
        suggestedName,
        mimeType,
        data: content,
        description,
        extensions: [`.${ext}`]
      });
      if (res.canceled) {
        setActionStatus(`Save .${ext} canceled`);
        return;
      }
      if (!res.ok) {
        const msg = res.error || `Could not save .${ext}`;
        setActionStatus(msg);
        showToast(msg);
        return;
      }
      const msg = `Saved .${ext}: ${res.savedPath || suggestedName}`;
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
    <div
      className={`${styles.backdrop} ui-focus-scrim`}
      role="dialog"
      aria-modal="true"
      aria-label="Print & Cookbook Studio"
    >
      <div className={`${styles.dialog} ui-mask-reveal`} data-testid="print-studio-dialog">
        {/* Top Header */}
        <div className={styles.header}>
          <div className={styles.headerTitleWrap}>
            <PrinterIcon width={20} height={20} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <h2 className={styles.headerTitle}>
                {singleMode ? "Print & Save Recipe" : "Print & Cookbook Studio"}
              </h2>
              <div className={styles.headerSub}>
                Exact format preview with Nutrition Appendix links and native printing
              </div>
            </div>
          </div>

          <IconButton
            variant="ghost" size="sm" data-testid="print_studio.close_btn"
            icon={<CloseIcon width={18} height={18} />}
            aria-label="Close"
            onClick={onClose}
          />
        </div>

        {/* Mobile View Tabs (Preview vs Combined Options & Recipes) */}
        <div className={styles.mobileTabs} role="tablist" aria-label="Print Studio Sections">
          <button
            type="button" role="tab" data-testid="print_studio.tab_preview"
            aria-selected={mobileTab === "preview"}
            className={`${styles.mobileTabBtn} ${mobileTab === "preview" ? styles.mobileTabBtnActive : ""}`.trim()}
            onClick={(): void => setMobileTab("preview")}
          >
            Preview ({selectedRecipes.length})
          </button>
          <button
            type="button" role="tab" data-testid="print_studio.tab_options"
            aria-selected={mobileTab === "options"}
            className={`${styles.mobileTabBtn} ${mobileTab === "options" ? styles.mobileTabBtnActive : ""}`.trim()}
            onClick={(): void => setMobileTab("options")}
          >
            {singleMode ? "Options" : "Options & Recipes"}
          </button>
        </div>

        {/* Body: Left Options + Right Live Preview */}
        <div className={styles.body}>
          <aside
            data-testid="print-studio-options-pane"
            className={`${styles.optionsPane} ${mobileTab !== "options" ? styles.paneHiddenMobile : ""}`.trim()}
          >
            <div>
              <label htmlFor="print_studio.format_select" className={styles.sectionLabel}>
                Output Format (Preview Target)
              </label>
              <select
                id="print_studio.format_select" data-testid="print_studio.format_select"
                value={outputFormat}
                onChange={(e): void => setOutputFormat(e.target.value as OutputFormat)}
                className={styles.fieldInput}
              >
                {FORMAT_OPTIONS.map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    {fmt.label}
                  </option>
                ))}
              </select>
            </div>

            {singleMode && (
              <div>
                <Button
                  type="button" variant="secondary" size="sm" data-testid="print_studio.expand_cookbook_btn"
                  onClick={(): void => {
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
                >
                  Build Multi-Recipe Cookbook Instead
                </Button>
              </div>
            )}

            {!singleMode && (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <div>
                  <label htmlFor="print_studio.folder_select" className={styles.sectionLabel}>
                    Folder / Source
                  </label>
                  <select
                    id="print_studio.folder_select" data-testid="print_studio.folder_select"
                    value={activeFolderId}
                    onChange={handleFolderChange}
                    className={styles.fieldInput}
                  >
                    <option value="all">All Recipes ({recipes.length})</option>
                    {collections.map((col) => {
                      const count = recipes.filter((r) => r.collectionIds?.includes(col.id)).length;
                      return (
                        <option key={col.id} value={col.id}>
                          {col.name} ({count} recipes)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 4, marginBottom: 6 }}>
                    <span className={styles.sectionLabel} style={{ margin: 0 }}>
                      Recipe Order ({selectedRecipes.length})
                    </span>
                    <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_az" onClick={sortAlphabetical}>A-Z</Button>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_course" onClick={sortCourse}>Course</Button>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_rating" onClick={sortByRating}>Rating</Button>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.select_all" onClick={selectAll}>All</Button>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.select_none" onClick={selectNone}>None</Button>
                    </div>
                  </div>

                  <input
                    type="text" data-testid="print_studio.search_input" aria-label="Filter recipes in cookbook"
                    placeholder="Filter recipes..."
                    value={searchFilter}
                    onChange={(e): void => setSearchFilter(e.target.value)}
                    className={styles.fieldInput}
                    style={{ marginBottom: 6 }}
                  />

                  <div className={styles.recipeOrderList}>
                    {visibleRecipeIds.map((rId) => {
                      const r = recipes.find((item) => item.id === rId);
                      if (!r) return null;
                      const isChecked = selectedIds.has(rId);
                      const realIdx = orderedRecipeIds.indexOf(rId);
                      return (
                        <div
                          key={rId}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "var(--px-4) var(--px-6)",
                            borderRadius: "var(--radius-sm)",
                            background: isChecked ? "var(--surface-alt)" : "transparent",
                            fontSize: "0.8125rem"
                          }}
                        >
                          <input
                            type="checkbox" data-testid="print_studio.recipe_checkbox" aria-label={`Include ${r.title}`}
                            checked={isChecked}
                            onChange={(): void => toggleRecipe(rId)}
                          />
                          <span
                            style={{
                              flex: 1,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              textDecoration: isChecked ? "none" : "line-through",
                              opacity: isChecked ? 1 : 0.5
                            }}
                          >
                            {realIdx + 1}. {r.title}
                          </span>
                          {r.rating > 0 && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: "0.72rem", color: "var(--hex-c77b16)", fontWeight: 700, flexShrink: 0 }}>
                              <StarIcon width={11} height={11} fill="currentColor" />
                              {r.rating}
                            </span>
                          )}
                          <div style={{ display: "flex", gap: 2 }}>
                            <button
                              type="button" data-testid="print_studio.move_up_btn"
                              disabled={realIdx <= 0}
                              onClick={(): void => moveRecipe(realIdx, "up")}
                              style={{ background: "none", border: "none", color: "var(--muted)", cursor: realIdx <= 0 ? "default" : "pointer", padding: 2 }}
                              aria-label={`Move ${r.title} up`}
                            >
                              <ChevronUp width={14} height={14} />
                            </button>
                            <button
                              type="button" data-testid="print_studio.move_down_btn"
                              disabled={realIdx < 0 || realIdx >= orderedRecipeIds.length - 1}
                              onClick={(): void => moveRecipe(realIdx, "down")}
                              style={{ background: "none", border: "none", color: "var(--muted)", cursor: realIdx >= orderedRecipeIds.length - 1 ? "default" : "pointer", padding: 2 }}
                              aria-label={`Move ${r.title} down`}
                            >
                              <ChevronDown width={14} height={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Document Title & Layout Options */}
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label htmlFor="print_studio.title_input" className={styles.sectionLabel}>
                  {singleMode ? "Document Header" : "Book Title & Author"}
                </label>
                <input
                  id="print_studio.title_input" data-testid="print_studio.title_input" type="text"
                  placeholder="Title..."
                  value={bookTitle}
                  onChange={(e): void => setBookTitle(e.target.value)}
                  className={styles.fieldInput}
                />
                {!singleMode && (
                  <>
                    <input
                      type="text" data-testid="print_studio.subtitle_input" aria-label="Cookbook subtitle"
                      placeholder="Subtitle..."
                      value={bookSubtitle}
                      onChange={(e): void => setBookSubtitle(e.target.value)}
                      className={styles.fieldInput}
                    />
                    <input
                      type="text" data-testid="print_studio.author_input" aria-label="Cookbook author"
                      placeholder="Author / Chef name..."
                      value={bookAuthor}
                      onChange={(e): void => setBookAuthor(e.target.value)}
                      className={styles.fieldInput}
                    />
                  </>
                )}
              </div>

              <div>
                <span className={styles.sectionLabel}>Layout & Content Options</span>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.875rem" }}>
                  {!singleMode && (
                    <>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                        <input type="checkbox" data-testid="print_studio.opt_cover" checked={includeCover} onChange={(e): void => setIncludeCover(e.target.checked)} />
                        Cover Page
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                        <input type="checkbox" data-testid="print_studio.opt_toc" checked={includeToc} onChange={(e): void => setIncludeToc(e.target.checked)} />
                        Table of Contents
                      </label>
                    </>
                  )}
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" data-testid="print_studio.opt_photos" checked={includePhotos} onChange={(e): void => setIncludePhotos(e.target.checked)} />
                    Include Recipe Photos
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" data-testid="print_studio.opt_notes" checked={includeNotes} onChange={(e): void => setIncludeNotes(e.target.checked)} />
                    Include Cook&apos;s Notes
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" data-testid="print_studio.opt_ratings" checked={includeRatings} onChange={(e): void => setIncludeRatings(e.target.checked)} />
                    Show Recipe Ratings
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" data-testid="print_studio.opt_nutrition" checked={includeNutrition} onChange={(e): void => setIncludeNutrition(e.target.checked)} />
                    Nutrition Appendix (Linked)
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" data-testid="print_studio.opt_two_col" checked={twoColumnLayout} onChange={(e): void => setTwoColumnLayout(e.target.checked)} />
                    2-Column Layout
                  </label>
                  {!singleMode && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                      <input type="checkbox" data-testid="print_studio.opt_page_break" checked={pageBreakAfterRecipe} onChange={(e): void => setPageBreakAfterRecipe(e.target.checked)} />
                      Start Each Recipe on Fresh Page
                    </label>
                  )}

                  <div>
                    <label htmlFor="print_studio.font_size_select" style={{ display: "block", fontSize: "0.75rem", color: "var(--muted)", marginBottom: 4 }}>
                      Typography Size
                    </label>
                    <select
                      id="print_studio.font_size_select" data-testid="print_studio.font_size_select"
                      value={fontSize}
                      onChange={(e): void => setFontSize(e.target.value as "compact" | "standard" | "large")}
                      className={styles.fieldInput}
                    >
                      <option value="standard">Standard Print (11pt)</option>
                      <option value="large">Large Print / Accessible (13pt)</option>
                      <option value="compact">Compact / Paper Saver (9.5pt)</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Live Preview Pane (Default Active on Mobile) */}
          <div
            data-testid="print-studio-preview-pane"
            className={`${styles.previewColumn} ${mobileTab !== "preview" ? styles.paneHiddenMobile : ""}`.trim()}
          >
            {/* Compact Format & Quick Options Bar Above Preview */}
            <div className={styles.quickOptionsBar} data-testid="print-quick-options">
              {FORMAT_OPTIONS.map((fmt) => (
                <button
                  key={fmt.id} type="button" data-testid="print_studio.quick_format_btn" data-format={fmt.id}
                  className={`${styles.quickChip} ${outputFormat === fmt.id ? styles.quickChipActive : ""}`.trim()}
                  onClick={(): void => setOutputFormat(fmt.id)}
                >
                  {fmt.id.toUpperCase()}
                </button>
              ))}
              {!singleMode && (
                <>
                  <button
                    type="button" data-testid="print_studio.quick_opt_cover"
                    className={`${styles.quickChip} ${includeCover ? styles.quickChipActive : ""}`.trim()}
                    onClick={(): void => setIncludeCover((v) => !v)}
                  >
                    Cover
                  </button>
                  <button
                    type="button" data-testid="print_studio.quick_opt_toc"
                    className={`${styles.quickChip} ${includeToc ? styles.quickChipActive : ""}`.trim()}
                    onClick={(): void => setIncludeToc((v) => !v)}
                  >
                    TOC
                  </button>
                </>
              )}
              <button
                type="button" data-testid="print_studio.quick_opt_photos"
                className={`${styles.quickChip} ${includePhotos ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setIncludePhotos((v) => !v)}
              >
                Photos
              </button>
              <button
                type="button" data-testid="print_studio.quick_opt_notes"
                className={`${styles.quickChip} ${includeNotes ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setIncludeNotes((v) => !v)}
              >
                Notes
              </button>
              <button
                type="button" data-testid="print_studio.quick_opt_ratings"
                className={`${styles.quickChip} ${includeRatings ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setIncludeRatings((v) => !v)}
              >
                Ratings
              </button>
              <button
                type="button" data-testid="print_studio.quick_opt_nutrition"
                className={`${styles.quickChip} ${includeNutrition ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setIncludeNutrition((v) => !v)}
              >
                Nutrition
              </button>
              <button
                type="button" data-testid="print_studio.quick_opt_columns"
                className={`${styles.quickChip} ${twoColumnLayout ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setTwoColumnLayout((v) => !v)}
              >
                {twoColumnLayout ? "2-Col" : "1-Col"}
              </button>
              <button
                type="button" data-testid="print_studio.quick_opt_font"
                className={styles.quickChip}
                onClick={cycleFontSize}
              >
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

        {/* Persistent Sticky Footer Bar */}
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
