import type { BackupArchiveData } from "../export/ownFormat";
import type { Recipe } from "../recipe/types";

export interface FieldDiff {
  field: string;
  label: string;
  currentSummary: string;
  incomingSummary: string;
  addedLines: string[];
  removedLines: string[];
}

export interface BackupDiffEntry {
  key: string;
  status: "added" | "modified" | "unchanged" | "onlyLocal";
  title: string;
  current?: Recipe;
  incoming?: Recipe;
  diffs: FieldDiff[];
}

export interface BackupDiffSummary {
  added: BackupDiffEntry[];
  modified: BackupDiffEntry[];
  unchanged: BackupDiffEntry[];
  onlyLocal: BackupDiffEntry[];
}

export interface BackupRestoreDecisions {
  addKeys: Set<string>;
  overwriteKeys: Set<string>;
  deleteLocalKeys: Set<string>;
  mergeMetadata: boolean;
}

export interface OverwritePlanItem {
  existing: Recipe;
  replacement: Recipe;
}

export interface BackupRestoreExecutionPlan {
  toAdd: Recipe[];
  toOverwrite: OverwritePlanItem[];
  toSkipCount: number;
  toDelete: Recipe[];
  mergeMetadata: boolean;
}

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase();
}

function flattenIngredients(recipe: Recipe): string[] {
  const lines: string[] = [];
  for (const group of recipe.ingredientGroups || []) {
    const prefix = group.heading ? `[${group.heading}] ` : "";
    for (const item of group.items || []) {
      lines.push(`${prefix}${item.raw}`.trim());
    }
  }
  return lines;
}

function flattenDirections(recipe: Recipe): string[] {
  const lines: string[] = [];
  for (const group of recipe.directionGroups || []) {
    const prefix = group.heading ? `[${group.heading}] ` : "";
    for (const step of group.steps || []) {
      const note = step.note ? ` (${step.note})` : "";
      lines.push(`${prefix}${step.text}${note}`.trim());
    }
  }
  return lines;
}

function diffLineLists(currentLines: string[], incomingLines: string[]): { added: string[]; removed: string[] } {
  const currentSet = new Set(currentLines);
  const incomingSet = new Set(incomingLines);
  const removed = currentLines.filter((line: string): boolean => !incomingSet.has(line));
  const added = incomingLines.filter((line: string): boolean => !currentSet.has(line));
  return { added, removed };
}

function normalizeOptionalString(value: string | undefined): string {
  return (value || "").trim();
}

function sortedUniqueStrings(values: string[] | undefined): string[] {
  return Array.from(new Set((values || []).map((v: string): string => v.trim()).filter(Boolean))).sort();
}

// Compute field-level git-style diffs between a current recipe and incoming backup recipe.
export function diffRecipeFields(current: Recipe, incoming: Recipe): FieldDiff[] {
  const diffs: FieldDiff[] = [];

  const textChecks: Array<{ field: string; label: string; a: string; b: string }> = [
    { field: "title", label: "Title", a: current.title.trim(), b: incoming.title.trim() },
    {
      field: "description",
      label: "Description",
      a: normalizeOptionalString(current.description),
      b: normalizeOptionalString(incoming.description)
    },
    {
      field: "sourceUrl",
      label: "Source URL",
      a: normalizeOptionalString(current.sourceUrl),
      b: normalizeOptionalString(incoming.sourceUrl)
    },
    { field: "notes", label: "Cook Notes", a: normalizeOptionalString(current.notes), b: normalizeOptionalString(incoming.notes) }
  ];

  for (const check of textChecks) {
    if (check.a !== check.b) {
      diffs.push({
        field: check.field,
        label: check.label,
        currentSummary: check.a || "(empty)",
        incomingSummary: check.b || "(empty)",
        removedLines: check.a ? [check.a] : [],
        addedLines: check.b ? [check.b] : []
      });
    }
  }

  const numberChecks: Array<{ field: string; label: string; a: number | undefined; b: number | undefined }> = [
    { field: "servings", label: "Servings", a: current.servings, b: incoming.servings },
    { field: "prepMinutes", label: "Prep Minutes", a: current.prepMinutes, b: incoming.prepMinutes },
    { field: "cookMinutes", label: "Cook Minutes", a: current.cookMinutes, b: incoming.cookMinutes },
    { field: "totalMinutes", label: "Total Minutes", a: current.totalMinutes, b: incoming.totalMinutes },
    { field: "rating", label: "Rating", a: current.rating, b: incoming.rating }
  ];

  for (const check of numberChecks) {
    if ((check.a ?? null) !== (check.b ?? null)) {
      diffs.push({
        field: check.field,
        label: check.label,
        currentSummary: check.a !== undefined ? String(check.a) : "(unset)",
        incomingSummary: check.b !== undefined ? String(check.b) : "(unset)",
        removedLines: check.a !== undefined ? [String(check.a)] : [],
        addedLines: check.b !== undefined ? [String(check.b)] : []
      });
    }
  }

  if (Boolean(current.favorite) !== Boolean(incoming.favorite)) {
    diffs.push({
      field: "favorite",
      label: "Favorite",
      currentSummary: current.favorite ? "Yes" : "No",
      incomingSummary: incoming.favorite ? "Yes" : "No",
      removedLines: [current.favorite ? "Favorite: Yes" : "Favorite: No"],
      addedLines: [incoming.favorite ? "Favorite: Yes" : "Favorite: No"]
    });
  }

  const listChecks: Array<{ field: string; label: string; a: string[]; b: string[] }> = [
    { field: "courses", label: "Courses", a: sortedUniqueStrings(current.courses), b: sortedUniqueStrings(incoming.courses) },
    {
      field: "categories",
      label: "Categories",
      a: sortedUniqueStrings(current.categories),
      b: sortedUniqueStrings(incoming.categories)
    },
    { field: "tags", label: "Tags", a: sortedUniqueStrings(current.tags), b: sortedUniqueStrings(incoming.tags) },
    {
      field: "collectionIds",
      label: "Folders",
      a: sortedUniqueStrings(current.collectionIds),
      b: sortedUniqueStrings(incoming.collectionIds)
    },
    { field: "photoIds", label: "Photos", a: sortedUniqueStrings(current.photoIds), b: sortedUniqueStrings(incoming.photoIds) }
  ];

  for (const check of listChecks) {
    if (check.a.join("|") !== check.b.join("|")) {
      const lineDiff = diffLineLists(check.a, check.b);
      diffs.push({
        field: check.field,
        label: check.label,
        currentSummary: check.a.join(", ") || "(none)",
        incomingSummary: check.b.join(", ") || "(none)",
        addedLines: lineDiff.added,
        removedLines: lineDiff.removed
      });
    }
  }

  const curIng = flattenIngredients(current);
  const incIng = flattenIngredients(incoming);
  if (curIng.join("\n") !== incIng.join("\n")) {
    const lineDiff = diffLineLists(curIng, incIng);
    diffs.push({
      field: "ingredients",
      label: "Ingredients",
      currentSummary: `${curIng.length} ingredient(s)`,
      incomingSummary: `${incIng.length} ingredient(s)`,
      addedLines: lineDiff.added.length > 0 ? lineDiff.added : incIng,
      removedLines: lineDiff.removed.length > 0 ? lineDiff.removed : curIng
    });
  }

  const curDir = flattenDirections(current);
  const incDir = flattenDirections(incoming);
  if (curDir.join("\n") !== incDir.join("\n")) {
    const lineDiff = diffLineLists(curDir, incDir);
    diffs.push({
      field: "directions",
      label: "Directions",
      currentSummary: `${curDir.length} step(s)`,
      incomingSummary: `${incDir.length} step(s)`,
      addedLines: lineDiff.added.length > 0 ? lineDiff.added : incDir,
      removedLines: lineDiff.removed.length > 0 ? lineDiff.removed : curDir
    });
  }

  return diffs;
}

// Compute categorized git-style diff between current local recipes and a backup archive.
export function computeBackupDiff(currentRecipes: Recipe[], backup: BackupArchiveData): BackupDiffSummary {
  const activeLocal = currentRecipes.filter((r: Recipe): boolean => !r.deletedAt);
  const localById = new Map<string, Recipe>(activeLocal.map((r: Recipe): [string, Recipe] => [r.id, r]));
  const localByTitle = new Map<string, Recipe>();
  for (const r of activeLocal) {
    const tKey = normalizeTitleKey(r.title);
    if (!localByTitle.has(tKey)) {
      localByTitle.set(tKey, r);
    }
  }

  const matchedLocalIds = new Set<string>();
  const added: BackupDiffEntry[] = [];
  const modified: BackupDiffEntry[] = [];
  const unchanged: BackupDiffEntry[] = [];

  for (let i = 0; i < (backup.recipes || []).length; i += 1) {
    const incoming = backup.recipes[i];
    let localMatch = localById.get(incoming.id);
    if (!localMatch) {
      const candidateByTitle = localByTitle.get(normalizeTitleKey(incoming.title));
      if (candidateByTitle && !matchedLocalIds.has(candidateByTitle.id)) {
        localMatch = candidateByTitle;
      }
    }

    if (!localMatch) {
      added.push({
        key: `add:${incoming.id || i}`,
        status: "added",
        title: incoming.title,
        incoming,
        diffs: []
      });
      continue;
    }

    matchedLocalIds.add(localMatch.id);
    const diffs = diffRecipeFields(localMatch, incoming);
    if (diffs.length === 0) {
      unchanged.push({
        key: `same:${localMatch.id}`,
        status: "unchanged",
        title: localMatch.title,
        current: localMatch,
        incoming,
        diffs: []
      });
    } else {
      modified.push({
        key: `mod:${localMatch.id}`,
        status: "modified",
        title: localMatch.title,
        current: localMatch,
        incoming,
        diffs
      });
    }
  }

  const onlyLocal: BackupDiffEntry[] = activeLocal
    .filter((r: Recipe): boolean => !matchedLocalIds.has(r.id))
    .map((r: Recipe): BackupDiffEntry => ({
      key: `local:${r.id}`,
      status: "onlyLocal",
      title: r.title,
      current: r,
      diffs: []
    }));

  return { added, modified, unchanged, onlyLocal };
}

// Create safe defaults: select new recipes, skip existing overwrites, and never delete local-only recipes.
export function createDefaultRestoreDecisions(diff: BackupDiffSummary): BackupRestoreDecisions {
  return {
    addKeys: new Set<string>(diff.added.map((entry: BackupDiffEntry): string => entry.key)),
    overwriteKeys: new Set<string>(),
    deleteLocalKeys: new Set<string>(),
    mergeMetadata: true
  };
}

export function planBackupRestoreExecution(
  diff: BackupDiffSummary,
  decisions: BackupRestoreDecisions
): BackupRestoreExecutionPlan {
  const toAdd: Recipe[] = [];
  for (const entry of diff.added) {
    if (decisions.addKeys.has(entry.key) && entry.incoming) {
      toAdd.push(entry.incoming);
    }
  }

  const toOverwrite: OverwritePlanItem[] = [];
  let toSkipCount = diff.unchanged.length;

  for (const entry of diff.modified) {
    if (decisions.overwriteKeys.has(entry.key) && entry.current && entry.incoming) {
      toOverwrite.push({
        existing: entry.current,
        replacement: {
          ...entry.incoming,
          id: entry.current.id,
          deletedAt: undefined
        }
      });
    } else {
      toSkipCount += 1;
    }
  }

  for (const entry of diff.added) {
    if (!decisions.addKeys.has(entry.key)) {
      toSkipCount += 1;
    }
  }

  const toDelete: Recipe[] = [];
  for (const entry of diff.onlyLocal) {
    if (decisions.deleteLocalKeys.has(entry.key) && entry.current) {
      toDelete.push(entry.current);
    }
  }

  return {
    toAdd,
    toOverwrite,
    toSkipCount,
    toDelete,
    mergeMetadata: decisions.mergeMetadata
  };
}
