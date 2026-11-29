import {
  useState,
  useMemo,
  type FC,
  type ReactElement,
  type ChangeEvent
} from "react";
import type { Recipe, Collection } from "../../domain/recipe/types";
import { resolvePhotoUrl } from "../../domain/recipe/photoPipeline";
import {
  generateCookbookHtml,
  generateCookbookMarkdown,
  generateCookbookText,
  printCookbookDocument,
  type CookbookOptions
} from "../../domain/export/cookbookGenerator";
import { generateCookbookPdf } from "../../domain/export/pdfGenerator";
import { saveFileWithPrompt } from "../../domain/export/fileSaveService";
import {
  CloseIcon,
  PrinterIcon,
  DownloadIcon,
  ChevronUp,
  ChevronDown
} from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Menu } from "../../ui/Menu";
import { useToast } from "../../ui/Toast";
import styles from "./CookbookBuilderModal.module.css";

export interface CookbookBuilderModalProps {
  recipes: Recipe[];
  collections: Collection[];
  initialCollectionId?: string;
  initialRecipeId?: string;
  onClose: () => void;
}

type StudioTab = "preview" | "options" | "recipes";

export const CookbookBuilderModal: FC<CookbookBuilderModalProps> = ({
  recipes,
  collections,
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

  const moveRecipe = (index: number, direction: "up" | "down"): void => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= orderedRecipeIds.length) return;
    const next = [...orderedRecipeIds];
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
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
      twoColumnLayout,
      pageBreakAfterRecipe,
      fontSize
    ]
  );

  const fileSlug = (currentOptions.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "openrecipebook");

  const handlePrint = async (): Promise<void> => {
    if (selectedRecipes.length === 0) {
      showToast("Select at least 1 recipe to print");
      return;
    }
    setBusyAction("print");
    try {
      const res = await printCookbookDocument(selectedRecipes, currentOptions);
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
      const pdfBytes = generateCookbookPdf(selectedRecipes, currentOptions);
      const suggestedName = singleMode ? `${fileSlug}.pdf` : `${fileSlug}-cookbook.pdf`;
      const res = await saveFileWithPrompt({
        suggestedName,
        mimeType: "application/pdf",
        data: pdfBytes,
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
        content = generateCookbookHtml(selectedRecipes, currentOptions);
        mimeType = "text/html;charset=utf-8";
        ext = "html";
        description = "HTML Document";
      } else if (format === "md") {
        content = generateCookbookMarkdown(selectedRecipes, currentOptions);
        mimeType = "text/markdown;charset=utf-8";
        ext = "md";
        description = "Markdown File";
      } else {
        content = generateCookbookText(selectedRecipes, currentOptions);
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

  const previewFontRem = fontSize === "large" ? "1.08rem" : fontSize === "compact" ? "0.84rem" : "0.95rem";

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Print & Cookbook Studio"
    >
      <div className={styles.dialog} data-testid="print-studio-dialog">
        {/* Top Header */}
        <div className={styles.header}>
          <div className={styles.headerTitleWrap}>
            <PrinterIcon width={20} height={20} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <h2 className={styles.headerTitle}>
                {singleMode ? "Print & Save Recipe" : "Print & Cookbook Studio"}
              </h2>
              <div className={styles.headerSub}>
                Live print preview alongside layout options, PDF export, and native printing
              </div>
            </div>
          </div>

          <IconButton
            variant="ghost"
            size="sm"
            data-testid="print-studio-close-btn"
            icon={<CloseIcon width={18} height={18} />}
            aria-label="Close"
            onClick={onClose}
          />
        </div>

        {/* Mobile View Tabs (Preview Default) */}
        <div className={styles.mobileTabs} role="tablist" aria-label="Print Studio Sections">
          <button
            type="button"
            role="tab"
            data-testid="print-tab-preview"
            aria-selected={mobileTab === "preview"}
            className={`${styles.mobileTabBtn} ${mobileTab === "preview" ? styles.mobileTabBtnActive : ""}`.trim()}
            onClick={(): void => setMobileTab("preview")}
          >
            Preview ({selectedRecipes.length})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="print-tab-options"
            aria-selected={mobileTab === "options"}
            className={`${styles.mobileTabBtn} ${mobileTab === "options" ? styles.mobileTabBtnActive : ""}`.trim()}
            onClick={(): void => setMobileTab("options")}
          >
            Options
          </button>
          {!singleMode && (
            <button
              type="button"
              role="tab"
              data-testid="print-tab-recipes"
              aria-selected={mobileTab === "recipes"}
              className={`${styles.mobileTabBtn} ${mobileTab === "recipes" ? styles.mobileTabBtnActive : ""}`.trim()}
              onClick={(): void => setMobileTab("recipes")}
            >
              Recipes ({selectedRecipes.length})
            </button>
          )}
        </div>

        {/* Body: Left Options + Right Live Preview */}
        <div className={styles.body}>
          <aside
            data-testid="print-studio-options-pane"
            className={`${styles.optionsPane} ${mobileTab === "preview" ? styles.paneHiddenMobile : ""}`.trim()}
          >
            {singleMode && (
              <div className={mobileTab === "recipes" ? styles.mobileHideInRecipes : ""}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  data-testid="print-expand-cookbook-btn"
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
              <div
                className={mobileTab === "options" ? styles.mobileHideInOptions : ""}
                style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}
              >
                <div>
                  <label htmlFor="cookbook-folder" className={styles.sectionLabel}>
                    Folder / Source
                  </label>
                  <select
                    id="cookbook-folder"
                    data-testid="print-folder-select"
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
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <span className={styles.sectionLabel} style={{ margin: 0 }}>
                      Recipe Order ({selectedRecipes.length})
                    </span>
                    <div style={{ display: "flex", gap: 4 }}>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_az" onClick={sortAlphabetical}>A-Z</Button>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.sort_course" onClick={sortCourse}>Course</Button>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.select_all" onClick={selectAll}>All</Button>
                      <Button type="button" variant="ghost" size="sm" data-testid="print_studio.select_none" onClick={selectNone}>None</Button>
                    </div>
                  </div>

                  <input
                    type="text"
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
                            padding: "4px 6px",
                            borderRadius: "var(--radius-sm)",
                            background: isChecked ? "var(--surface-alt)" : "transparent",
                            fontSize: "0.8125rem"
                          }}
                        >
                          <input
                            type="checkbox"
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
                          <div style={{ display: "flex", gap: 2 }}>
                            <button
                              type="button"
                              disabled={realIdx <= 0}
                              onClick={(): void => moveRecipe(realIdx, "up")}
                              style={{ background: "none", border: "none", color: "var(--muted)", cursor: realIdx <= 0 ? "default" : "pointer", padding: 2 }}
                              aria-label={`Move ${r.title} up`}
                            >
                              <ChevronUp width={14} height={14} />
                            </button>
                            <button
                              type="button"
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
            <div
              className={mobileTab === "recipes" ? styles.mobileHideInRecipes : ""}
              style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label htmlFor="book-title-input" className={styles.sectionLabel}>
                  {singleMode ? "Document Header" : "Book Title & Author"}
                </label>
                <input
                  id="book-title-input"
                  data-testid="print-title-input"
                  type="text"
                  placeholder="Title..."
                  value={bookTitle}
                  onChange={(e): void => setBookTitle(e.target.value)}
                  className={styles.fieldInput}
                />
                {!singleMode && (
                  <>
                    <input
                      type="text"
                      placeholder="Subtitle..."
                      value={bookSubtitle}
                      onChange={(e): void => setBookSubtitle(e.target.value)}
                      className={styles.fieldInput}
                    />
                    <input
                      type="text"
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
                    <input type="checkbox" data-testid="print_studio.opt_nutrition" checked={includeNutrition} onChange={(e): void => setIncludeNutrition(e.target.checked)} />
                    Include Nutrition Facts
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" data-testid="print_studio.opt_two_col" checked={twoColumnLayout} onChange={(e): void => setTwoColumnLayout(e.target.checked)} />
                    2-Column Layout (Desktop / PDF)
                  </label>
                  {!singleMode && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                      <input type="checkbox" data-testid="print_studio.opt_page_break" checked={pageBreakAfterRecipe} onChange={(e): void => setPageBreakAfterRecipe(e.target.checked)} />
                      Start Each Recipe on Fresh Page
                    </label>
                  )}

                  <div>
                    <label htmlFor="cookbook-font-size" style={{ display: "block", fontSize: "0.75rem", color: "var(--muted)", marginBottom: 4 }}>
                      Typography Size
                    </label>
                    <select
                      id="cookbook-font-size"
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
            {/* Compact Quick Options Bar Above Preview */}
            <div className={styles.quickOptionsBar} data-testid="print-quick-options">
              {!singleMode && (
                <>
                  <button
                    type="button"
                    data-testid="quick-opt-cover"
                    className={`${styles.quickChip} ${includeCover ? styles.quickChipActive : ""}`.trim()}
                    onClick={(): void => setIncludeCover((v) => !v)}
                  >
                    Cover
                  </button>
                  <button
                    type="button"
                    data-testid="quick-opt-toc"
                    className={`${styles.quickChip} ${includeToc ? styles.quickChipActive : ""}`.trim()}
                    onClick={(): void => setIncludeToc((v) => !v)}
                  >
                    TOC
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="quick-opt-photos"
                className={`${styles.quickChip} ${includePhotos ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setIncludePhotos((v) => !v)}
              >
                Photos
              </button>
              <button
                type="button"
                data-testid="quick-opt-notes"
                className={`${styles.quickChip} ${includeNotes ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setIncludeNotes((v) => !v)}
              >
                Notes
              </button>
              <button
                type="button"
                data-testid="quick-opt-nutrition"
                className={`${styles.quickChip} ${includeNutrition ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setIncludeNutrition((v) => !v)}
              >
                Nutrition
              </button>
              <button
                type="button"
                data-testid="quick-opt-columns"
                className={`${styles.quickChip} ${twoColumnLayout ? styles.quickChipActive : ""}`.trim()}
                onClick={(): void => setTwoColumnLayout((v) => !v)}
              >
                {twoColumnLayout ? "2-Col" : "1-Col"}
              </button>
              <button
                type="button"
                data-testid="quick-opt-font"
                className={styles.quickChip}
                onClick={cycleFontSize}
              >
                Font: {fontSize}
              </button>
            </div>

            <div className={styles.previewScroll}>
              <div
                className={styles.paperSheet}
                data-testid="print-preview-paper"
                data-columns={twoColumnLayout ? "2" : "1"}
                style={{ fontSize: previewFontRem }}
              >
                {selectedRecipes.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "36px 16px", color: "#666" }}>
                    <h3 style={{ margin: "0 0 8px 0" }}>No Recipes Selected</h3>
                    <p style={{ margin: 0, fontSize: "0.875rem" }}>
                      Select at least one recipe in the Recipes tab to preview, print, or save.
                    </p>
                  </div>
                ) : (
                  <>
                    {includeCover && (
                      <div
                        style={{
                          minHeight: "260px",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          textAlign: "center",
                          borderBottom: "2px dashed #ccc",
                          paddingBottom: "var(--space-6)",
                          marginBottom: "var(--space-6)"
                        }}
                      >
                        <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.15em", color: "#777" }}>
                          OpenRecipeBook Collection
                        </span>
                        <h1 style={{ fontFamily: "Georgia, serif", fontSize: "2rem", margin: "10px 0 6px 0", color: "#1c3320" }}>
                          {currentOptions.title}
                        </h1>
                        {currentOptions.subtitle && (
                          <p style={{ fontStyle: "italic", color: "#555", margin: "0 0 12px 0" }}>
                            {currentOptions.subtitle}
                          </p>
                        )}
                        <div style={{ width: "60px", height: "2px", background: "#ca6531", margin: "10px auto" }} />
                        {currentOptions.author && (
                          <p style={{ fontWeight: 600, fontSize: "0.9rem", margin: "0 0 4px 0", color: "#333" }}>
                            Curated by {currentOptions.author}
                          </p>
                        )}
                        <p style={{ fontSize: "0.8rem", color: "#777", margin: 0 }}>
                          {selectedRecipes.length} Recipes &bull; Ready to Print
                        </p>
                      </div>
                    )}

                    {includeToc && (
                      <div style={{ borderBottom: "1px solid #ddd", paddingBottom: "var(--space-5)", marginBottom: "var(--space-5)" }}>
                        <h3 style={{ fontFamily: "Georgia, serif", fontSize: "1.2rem", margin: "0 0 10px 0", color: "#1c3320" }}>
                          Table of Contents
                        </h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {selectedRecipes.map((r, idx) => (
                            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", gap: 8 }}>
                              <span>
                                <strong>{idx + 1}.</strong> {r.title}
                              </span>
                              <span style={{ color: "#777", fontStyle: "italic", flexShrink: 0 }}>
                                {r.courses.join(", ") || "General"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedRecipes.map((r, rIdx) => {
                      const photoUrl = resolvePhotoUrl(r.photoIds?.[0]);
                      return (
                        <article
                          key={r.id}
                          style={{
                            paddingBottom: "var(--space-6)",
                            marginBottom: "var(--space-6)",
                            borderBottom: rIdx < selectedRecipes.length - 1 ? "1px solid #eee" : "none"
                          }}
                        >
                          <h2 style={{ fontFamily: "Georgia, serif", fontSize: "1.45rem", margin: "0 0 4px 0", color: "#1c3320" }}>
                            {r.title}
                          </h2>
                          {r.description && (
                            <p style={{ fontStyle: "italic", color: "#555", fontSize: "0.9em", margin: "0 0 8px 0" }}>
                              {r.description}
                            </p>
                          )}
                          <div style={{ fontSize: "0.82em", color: "#555", marginBottom: "12px", borderTop: "1px solid #eee", borderBottom: "1px solid #eee", padding: "4px 0" }}>
                            <span>Servings: {r.servings}</span>
                            {Number(r.prepMinutes) > 0 && <span> &bull; Prep: {r.prepMinutes}m</span>}
                            {Number(r.cookMinutes) > 0 && <span> &bull; Cook: {r.cookMinutes}m</span>}
                            {r.courses.length > 0 && <span> &bull; {r.courses.join(", ")}</span>}
                          </div>

                          {includePhotos && photoUrl && (
                            <div style={{ textAlign: "center", margin: "10px 0 14px" }}>
                              <img
                                src={photoUrl}
                                alt={r.title}
                                style={{ maxHeight: "150px", maxWidth: "100%", objectFit: "cover", borderRadius: "4px" }}
                              />
                            </div>
                          )}

                          <div className={twoColumnLayout ? styles.paperTwoCol : styles.paperOneCol}>
                            <div>
                              <h4 style={{ textTransform: "uppercase", fontSize: "0.8em", letterSpacing: "0.05em", color: "#263e28", margin: "0 0 6px 0" }}>
                                Ingredients
                              </h4>
                              {r.ingredientGroups.map((g, gIdx) => (
                                <div key={gIdx} style={{ marginBottom: 6 }}>
                                  {g.heading && <strong style={{ fontSize: "0.85em" }}>{g.heading}</strong>}
                                  <ul style={{ paddingLeft: "18px", margin: "2px 0 0 0", fontSize: "0.9em" }}>
                                    {g.items.map((i) => (
                                      <li key={i.id} style={{ marginBottom: 3 }}>{i.raw}</li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>

                            <div>
                              <h4 style={{ textTransform: "uppercase", fontSize: "0.8em", letterSpacing: "0.05em", color: "#263e28", margin: "0 0 6px 0" }}>
                                Directions
                              </h4>
                              {r.directionGroups.map((g, gIdx) => (
                                <div key={gIdx} style={{ marginBottom: 6 }}>
                                  {g.heading && <strong style={{ fontSize: "0.85em" }}>{g.heading}</strong>}
                                  <ol style={{ paddingLeft: "18px", margin: "2px 0 0 0", fontSize: "0.9em" }}>
                                    {g.steps.map((s) => (
                                      <li key={s.id} style={{ marginBottom: 4 }}>
                                        {s.text}
                                        {s.note && <em style={{ color: "#666" }}> ({s.note})</em>}
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              ))}
                            </div>
                          </div>

                          {includeNotes && r.notes && (
                            <div style={{ marginTop: "12px", paddingTop: "8px", borderTop: "1px dashed #ddd", fontSize: "0.85em", color: "#333" }}>
                              <strong>Cook&apos;s Notes:</strong> {r.notes}
                            </div>
                          )}

                          {includeNutrition && r.nutrition && (
                            <div style={{ marginTop: "8px", fontSize: "0.8em", color: "#555", borderTop: "1px solid #eee", paddingTop: "4px" }}>
                              <strong>Nutrition:</strong>{" "}
                              {Object.entries(r.nutrition).map(([k, v]) => `${k}: ${v}`).join(" | ")}
                            </div>
                          )}

                          {pageBreakAfterRecipe && rIdx < selectedRecipes.length - 1 && (
                            <div style={{ margin: "20px 0 10px", textAlign: "center", borderTop: "1px dashed #ccc", position: "relative" }}>
                              <span style={{ position: "relative", top: "-10px", background: "#ffffff", padding: "0 10px", fontSize: "0.7rem", color: "#888", textTransform: "uppercase", letterSpacing: "0.1em" }}>
                                Page Break
                              </span>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Persistent Sticky Footer Bar */}
        <div className={styles.footer}>
          <div className={styles.footerStatus} data-testid="print-studio-status">
            {actionStatus || `${selectedRecipes.length} recipe(s) ready`}
          </div>
          <div className={styles.footerActions}>
            <Button
              type="button"
              variant="primary"
              size="sm"
              data-testid="print-studio-print-btn"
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
              variant="secondary"
              size="sm"
              data-testid="print-studio-save-pdf-btn"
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
                  variant="secondary"
                  size="sm"
                  data-testid="print-studio-save-as-btn"
                  disabled={busyAction !== null}
                >
                  Save As
                </Button>
              }
              items={[
                {
                  id: "save-html",
                  testId: "print-studio-save-html-btn",
                  label: "Save HTML (.html)",
                  disabled: busyAction !== null,
                  onClick: (): void => {
                    void handleSaveFormat("html");
                  }
                },
                {
                  id: "save-md",
                  testId: "print-studio-save-md-btn",
                  label: "Save Markdown (.md)",
                  disabled: busyAction !== null,
                  onClick: (): void => {
                    void handleSaveFormat("md");
                  }
                },
                {
                  id: "save-txt",
                  testId: "print-studio-save-txt-btn",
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
