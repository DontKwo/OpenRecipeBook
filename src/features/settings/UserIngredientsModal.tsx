import { useState, useMemo, useRef, type FC, type ReactElement, type ChangeEvent, type FormEvent } from "react";
import type { DictionaryIngredient, UnitFamily, IngredientSubstitution } from "../../domain/recipe/types";
import { BUILT_IN_INGREDIENTS } from "../../data/defaultIngredients";
import { getSubstitutionsForIngredient } from "../../domain/ingredients/substitutions";
import { saveFileWithPrompt } from "../../domain/export/fileSaveService";
import {
  parseImportedIngredientsJson,
  serializeUserIngredientsJson
} from "../../domain/ingredients/ingredientInterop";
import { PlusIcon, TrashIcon, DownloadIcon, UploadIcon } from "../../ui/icons";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { useToast } from "../../ui/Toast";

export interface UserIngredientsModalProps {
  userIngredients: DictionaryIngredient[];
  onSaveIngredient: (item: DictionaryIngredient) => void | Promise<void>;
  onDeleteIngredient: (id: string) => void | Promise<void>;
  onImportUserIngredients: (items: DictionaryIngredient[]) => void | Promise<void>;
  onClose: () => void;
}

export const UserIngredientsModal: FC<UserIngredientsModalProps> = ({
  userIngredients,
  onSaveIngredient,
  onDeleteIngredient,
  onImportUserIngredients,
  onClose
}): ReactElement => {
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [onlyWithSubs, setOnlyWithSubs] = useState<boolean>(false);
  const [ioStatus, setIoStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // New ingredient form state
  const [name, setName] = useState<string>("");
  const [aliases, setAliases] = useState<string>("");
  const [aisle, setAisle] = useState<string>("Pantry");
  const [unitFamily, setUnitFamily] = useState<UnitFamily>("volume");
  const [gramsPerMl, setGramsPerMl] = useState<string>("");

  const allIngredients = useMemo((): DictionaryIngredient[] => {
    return [...userIngredients, ...BUILT_IN_INGREDIENTS];
  }, [userIngredients]);

  const filtered = useMemo((): DictionaryIngredient[] => {
    const normalizedQuery = searchQuery.toLowerCase().trim();
    return allIngredients.filter((item: DictionaryIngredient): boolean => {
      const subs = item.substitutions && item.substitutions.length > 0
        ? item.substitutions
        : getSubstitutionsForIngredient(item.name);

      if (onlyWithSubs && subs.length === 0) {
        return false;
      }

      if (!normalizedQuery) return true;

      const matchName = item.name.toLowerCase().includes(normalizedQuery);
      const matchAlias = item.aliases.some((aliasText: string): boolean => aliasText.toLowerCase().includes(normalizedQuery));
      const matchSub = subs.some((subItem) =>
        subItem.substituteIngredient.toLowerCase().includes(normalizedQuery) ||
        subItem.why.toLowerCase().includes(normalizedQuery) ||
        subItem.when.toLowerCase().includes(normalizedQuery)
      );
      return matchName || matchAlias || matchSub;
    });
  }, [allIngredients, searchQuery, onlyWithSubs]);

  const handleCreate = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!name.trim()) return;

    const aliasList = aliases
      .split(",")
      .map((aliasText: string): string => aliasText.trim())
      .filter(Boolean);

    const newItem: DictionaryIngredient = {
      id: `user-ing-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim().toLowerCase(),
      aliases: aliasList,
      aisle: aisle.trim() || "Pantry",
      unitFamily,
      gramsPerMl: gramsPerMl ? parseFloat(gramsPerMl) : undefined,
      user: true
    };

    await onSaveIngredient(newItem);
    setName("");
    setAliases("");
    setGramsPerMl("");
    setShowAddForm(false);
    setIoStatus({ kind: "ok", text: `Added custom ingredient "${newItem.name}"` });
    showToast(`Added custom ingredient "${newItem.name}"`);
  };

  const handleExportJson = async (): Promise<void> => {
    const jsonText = serializeUserIngredientsJson(userIngredients);
    const res = await saveFileWithPrompt({
      suggestedName: `my-custom-ingredients-${new Date().toISOString().slice(0, 10)}.json`,
      mimeType: "application/json;charset=utf-8",
      data: jsonText,
      description: "Custom Ingredients JSON",
      extensions: [".json"]
    });
    if (res.canceled) {
      setIoStatus({ kind: "ok", text: "Ingredients export canceled." });
      return;
    }
    if (!res.ok) {
      const msg = res.error || "Failed to export custom ingredients.";
      setIoStatus({ kind: "error", text: msg });
      showToast(msg);
      return;
    }
    const msg = `Exported ${userIngredients.length} custom ingredient(s) to ${res.savedPath || "file"}`;
    setIoStatus({ kind: "ok", text: msg });
    showToast(msg);
  };

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = typeof file.text === "function"
        ? await file.text()
        : await new Promise<string>((resolve, reject): void => {
            const reader = new FileReader();
            reader.onload = (): void => resolve(String(reader.result || ""));
            reader.onerror = (): void => reject(reader.error || new Error("Read failed"));
            reader.readAsText(file);
          });

      const parsed = parseImportedIngredientsJson(text);
      if (!parsed.ok) {
        const errMsg = parsed.error || "Failed to parse ingredients JSON file";
        setIoStatus({ kind: "error", text: errMsg });
        showToast(errMsg);
        return;
      }
      await onImportUserIngredients(parsed.items);
      const okMsg = `Imported ${parsed.items.length} custom ingredient(s)${
        parsed.skippedCount > 0 ? ` (${parsed.skippedCount} skipped)` : ""
      }`;
      setIoStatus({ kind: "ok", text: okMsg });
      showToast(okMsg);
    } catch (err: unknown) {
      const msg = `Failed to read ingredients JSON file: ${err instanceof Error ? err.message : String(err)}`;
      setIoStatus({ kind: "error", text: msg });
      showToast(msg);
    }
  };

  return (
    <Dialog
      isOpen={true}
      title="My Ingredients Dictionary"
      onClose={onClose}
      maxWidth={680}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
          {userIngredients.length} custom entries | {BUILT_IN_INGREDIENTS.length} built-in
        </div>

        {/* Action bar: Search, Add, Import/Export */}
        <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="search"
            data-testid="ingredients.search_input"
            value={searchQuery}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setSearchQuery(e.target.value)}
            placeholder="Search ingredients & aliases..."
            style={{
              flex: 1,
              minWidth: "var(--px-180)",
              padding: "var(--px-8) var(--px-12)",
              borderRadius: "var(--radius-full)",
              border: "var(--px-1) solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)"
            }}
          />
          <Button type="button" variant="primary" size="sm" data-testid="ingredients.add_btn" onClick={(): void => setShowAddForm(!showAddForm)}>
            <PlusIcon width={14} height={14} /> Add Ingredient
          </Button>

          <Button type="button" variant={onlyWithSubs ? "primary" : "secondary"} size="sm" data-testid="ingredients.filter_subs_btn" onClick={(): void => setOnlyWithSubs(!onlyWithSubs)}>
            {onlyWithSubs ? "All Ingredients" : "Has Substitutions"}
          </Button>

          <Button type="button" variant="secondary" size="sm" data-testid="ingredients.export_btn" icon={<DownloadIcon width={15} height={15} />} onClick={(): void => {
              void handleExportJson();
            }}>
            Export JSON
          </Button>

          <input
            ref={importInputRef}
            data-testid="ingredients.import_input"
            aria-label="Import custom ingredients JSON"
            type="file"
            hidden
            className="ui-sr-only"
            accept=".json,application/json"
            onChange={(e): void => {
              void handleImportJson(e);
            }}
          />
          <Button type="button" variant="secondary" size="sm" data-testid="ingredients.import_btn" icon={<UploadIcon width={15} height={15} />} onClick={(): void => importInputRef.current?.click()}>
            Import JSON
          </Button>
        </div>

        {ioStatus && (
          <div
            data-testid="ingredients-status-banner"
            style={{
              padding: "var(--px-8) var(--px-12)",
              borderRadius: "var(--radius-sm)",
              fontSize: "0.8125rem",
              background: ioStatus.kind === "error"
                ? "color-mix(in srgb, var(--hex-b84c2a) 14%, transparent)"
                : "color-mix(in srgb, var(--hex-2e7d32) 12%, transparent)",
              color: ioStatus.kind === "error" ? "var(--hex-b84c2a)" : "var(--hex-2e7d32)",
              border: `var(--px-1) solid ${ioStatus.kind === "error" ? "var(--hex-b84c2a)" : "var(--hex-2e7d32)"}`
            }}
          >
            {ioStatus.text}
          </div>
        )}

        {/* Add Form Drawer */}
        {showAddForm && (
          <form
            onSubmit={(e): void => {
              void handleCreate(e);
            }}
            style={{
              background: "var(--surface-alt)",
              padding: "var(--space-4)",
              borderRadius: "var(--radius-md)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)"
            }}
          >
            <h4 style={{ margin: 0 }}>Add Custom Ingredient</h4>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--muted)" }}>
                  Name *
                </label>
                <input
                  required
                  type="text"
                  data-testid="ingredients.name_input"
                  value={name}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => setName(e.target.value)}
                  placeholder="e.g. oat milk"
                  style={{
                    width: "100%",
                    padding: "var(--px-6) var(--px-8)",
                    borderRadius: "var(--radius-sm)",
                    border: "var(--px-1) solid var(--border)",
                    background: "var(--surface)",
                    color: "var(--text)"
                  }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--muted)" }}>
                  Aisle
                </label>
                <input
                  type="text"
                  data-testid="ingredients.aisle_input"
                  value={aisle}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => setAisle(e.target.value)}
                  placeholder="e.g. Dairy / Plant Milk"
                  style={{
                    width: "100%",
                    padding: "var(--px-6) var(--px-8)",
                    borderRadius: "var(--radius-sm)",
                    border: "var(--px-1) solid var(--border)",
                    background: "var(--surface)",
                    color: "var(--text)"
                  }}
                />
              </div>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--muted)" }}>
                Aliases (comma separated)
              </label>
              <input
                type="text"
                data-testid="ingredients.aliases_input"
                value={aliases}
                onChange={(e: ChangeEvent<HTMLInputElement>): void => setAliases(e.target.value)}
                placeholder="e.g. oatmilk, barista oat milk"
                style={{
                  width: "100%",
                  padding: "var(--px-6) var(--px-8)",
                  borderRadius: "var(--radius-sm)",
                  border: "var(--px-1) solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)"
                }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--muted)" }}>
                  Unit Family
                </label>
                <select
                  data-testid="ingredients.unit_family_select"
                  aria-label="Ingredient unit family"
                  value={unitFamily}
                  onChange={(e: ChangeEvent<HTMLSelectElement>): void => setUnitFamily(e.target.value as UnitFamily)}
                  style={{
                    width: "100%",
                    padding: "var(--px-6) var(--px-8)",
                    borderRadius: "var(--radius-sm)",
                    border: "var(--px-1) solid var(--border)",
                    background: "var(--surface)",
                    color: "var(--text)"
                  }}
                >
                  <option value="volume">Volume (cups, ml, tbsp)</option>
                  <option value="weight">Weight (grams, oz, lb)</option>
                  <option value="count">Count (pieces, cans, cloves)</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--muted)" }}>
                  Density (grams per ml, optional)
                </label>
                <input
                  type="number"
                  step="any"
                  data-testid="ingredients.density_input"
                  onWheel={(e): void => e.currentTarget.blur()}
                  value={gramsPerMl}
                  onChange={(e: ChangeEvent<HTMLInputElement>): void => setGramsPerMl(e.target.value)}
                  placeholder="e.g. 1.03"
                  style={{
                    width: "100%",
                    padding: "var(--px-6) var(--px-8)",
                    borderRadius: "var(--radius-sm)",
                    border: "var(--px-1) solid var(--border)",
                    background: "var(--surface)",
                    color: "var(--text)"
                  }}
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-2)" }}>
              <Button type="button" variant="secondary" size="sm" data-testid="ingredients.cancel_btn" onClick={(): void => setShowAddForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" data-testid="ingredients.save_btn" className="ui-pulse-confirm">
                Save Ingredient
              </Button>
            </div>
          </form>
        )}

        {/* List of Ingredients */}
        <div className="ui-rubber-scroll" style={{ maxHeight: "var(--px-360)", overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: "var(--px-6)" }}>
          {filtered.map((item: DictionaryIngredient): ReactElement => {
            const subs = item.substitutions && item.substitutions.length > 0
              ? item.substitutions
              : getSubstitutionsForIngredient(item.name);
            const isExpanded = expandedSubId === item.id;

            return (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "var(--px-8) var(--px-12)",
                  borderRadius: "var(--radius-sm)",
                  border: "var(--px-1) solid var(--border)",
                  background: isExpanded ? "var(--surface-alt)" : "var(--surface)",
                  fontSize: "0.875rem"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>
                      {item.name}{" "}
                      {item.user && (
                        <span
                          style={{
                            fontSize: "0.75rem",
                            background: "var(--accent)",
                            color: "var(--accent-contrast)",
                            padding: "var(--px-1) var(--px-6)",
                            borderRadius: "var(--radius-full)"
                          }}
                        >
                          Custom
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>
                      Aisle: {item.aisle} | Family: {item.unitFamily}
                      {item.aliases.length > 0 && ` | Aliases: ${item.aliases.join(", ")}`}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    {subs.length > 0 && (
                      <button
                        type="button"
                        data-testid="ingredients.subs_toggle_btn"
                        onClick={(): void => setExpandedSubId(isExpanded ? null : item.id)}
                        style={{
                          background: "var(--surface)",
                          border: "var(--px-1) solid var(--border)",
                          borderRadius: "var(--radius-full)",
                          padding: "var(--px-3) var(--px-10)",
                          fontSize: "0.75rem",
                          cursor: "pointer",
                          color: "var(--accent)",
                          fontWeight: 600
                        }}
                      >
                        {subs.length} Substitute{subs.length > 1 ? "s" : ""} ({isExpanded ? "Hide" : "View"})
                      </button>
                    )}

                    {item.user && (
                      <IconButton
                        icon={<TrashIcon width={16} height={16} />}
                        aria-label={`Delete custom ingredient ${item.name}`}
                        size="sm"
                        onClick={(): void => {
                          void onDeleteIngredient(item.id);
                        }}
                      />
                    )}
                  </div>
                </div>

                {isExpanded && subs.length > 0 && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: 8,
                      background: "var(--surface)",
                      borderRadius: "var(--radius-sm)",
                      border: "var(--px-1) solid var(--border)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6
                    }}
                  >
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--accent)" }}>
                      Culinary Substitutions for {item.name}:
                    </div>
                    {subs.map((sub: IngredientSubstitution, idx: number): ReactElement => (
                      <div
                        key={idx}
                        style={{
                          padding: "var(--px-6) var(--px-8)",
                          background: "var(--surface-alt)",
                          borderRadius: "var(--radius-sm)",
                          border: "var(--px-1) solid var(--border)",
                          fontSize: "0.75rem",
                          display: "flex",
                          flexDirection: "column",
                          gap: 3
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
                          <strong>{sub.substituteIngredient}</strong>
                          <span
                            style={{
                              fontWeight: 700,
                              padding: "var(--px-1) var(--px-6)",
                              borderRadius: 4,
                              background: sub.qualityGrade.startsWith("A") ? "var(--hex-e8f5e9)" : "var(--hex-fff3e0)",
                              color: sub.qualityGrade.startsWith("A") ? "var(--hex-2e7d32)" : "var(--hex-b26a00)"
                            }}
                          >
                            Grade {sub.qualityGrade} ({sub.ratio}x ratio)
                          </span>
                        </div>
                        {sub.amountNote && (
                          <div style={{ color: "var(--warning)", fontWeight: 600 }}>{sub.amountNote}</div>
                        )}
                        <div><strong>Why:</strong> {sub.why}</div>
                        <div><strong>When:</strong> {sub.when}</div>
                        <div><strong>How:</strong> {sub.how}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
};
