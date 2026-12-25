import type { Recipe } from "../recipe/types";
import { normalizeRecipe } from "../recipe/normalize";
import { exportRecipeToJson, importRecipeFromJson } from "../export/ownFormat";
import { parseSchemaRecipeJsonLd } from "../import/jsonld";
import { parseTandoorRecipesJson } from "../import/serverExports";
import { parsePlainTextRecipe } from "../import/textRecipeParser";
import {
  classifyStorageFilename,
  detectPlatform,
  extractRecipeMetadataFromText,
  getNativeApi,
  getRecipeStorageFilename,
  getWindowRef,
  hasNativeFolderPicker,
  sanitizeStorageFilename
} from "./storageBridge";
import {
  clearPreviousBrowserDirHandle,
  deleteFileFromDirectoryHandle,
  deleteStorageFile,
  getActiveBrowserDirHandle,
  getLocationHistory,
  getPreviousBrowserDirHandle,
  getVirtualPreviousPath,
  getVirtualStoragePath,
  memoryVirtualFiles,
  readStorageFileText,
  readVirtualFileMap,
  readVirtualLocations,
  recordLocationHistory,
  setBrowserDirHandles,
  setVirtualPreviousPath,
  setVirtualStoragePath,
  utf8ByteLength,
  VIRTUAL_FILES_KEY,
  writeFileToDirectoryHandle,
  writeSettingValue,
  writeStorageFileText,
  writeVirtualFileMap,
  writeVirtualLocations
} from "./virtualStorage";
import {
  METADATA_FILENAME,
  type ChangeSaveLocationResult,
  type LibraryMetadataSnapshot,
  type StorageFileEntry,
  type StorageLocationInfo,
  type SyncStorageResult,
  type TransferStorageFilesResult,
  type VirtualStorageRecord
} from "./storageTypes";

export async function getStorageLocationInfo(recipes: Recipe[] = []): Promise<StorageLocationInfo> {
  const api = getNativeApi();
  if (api?.getStorageInfo) {
    try {
      const res = await api.getStorageInfo();
      if (res.ok && res.storagePath) {
        const files = (res.files || []).map((entry: StorageFileEntry): StorageFileEntry => ({
          ...entry,
          kind: entry.kind || classifyStorageFilename(entry.name)
        }));
        const recipeFiles = files.filter((f: StorageFileEntry): boolean => f.kind === "recipe");
        const locationHistory = res.locationHistory || (await getLocationHistory());
        return {
          platform: res.platform || detectPlatform(),
          storagePath: res.storagePath,
          canOpenSystemFolder: res.canOpenSystemFolder ?? true,
          canChooseFolder: res.canChooseFolder ?? false,
          hasNativePicker: hasNativeFolderPicker(),
          previousStoragePath: res.previousStoragePath,
          previousFileCount: res.previousFileCount,
          files,
          recipeFileCount: recipeFiles.length,
          locationHistory
        };
      }
    } catch {
      // Fall back to virtual storage listing below
    }
  }

  const storagePath = await getVirtualStoragePath();
  const prevPath = await getVirtualPreviousPath();
  const hasPendingTransfer = Boolean(prevPath && prevPath !== storagePath);
  const virtualMap = await readVirtualFileMap();

  // Seed virtual entries for initial storage when no transfer is pending
  if (!hasPendingTransfer) {
    let changed = false;
    for (const recipe of recipes) {
      if (recipe.deletedAt) continue;
      const filename = getRecipeStorageFilename(recipe);
      if (!virtualMap[filename]) {
        const json = exportRecipeToJson(recipe);
        virtualMap[filename] = {
          name: filename,
          content: json,
          sizeBytes: utf8ByteLength(json),
          updatedAt: recipe.updatedAt || new Date().toISOString()
        };
        changed = true;
      }
    }
    if (changed) {
      await writeVirtualFileMap(virtualMap);
    }
  }

  const locations = await readVirtualLocations();
  const previousFileCount = hasPendingTransfer ? Object.keys(locations[prevPath] || {}).length : undefined;

  const sep = storagePath.includes("\\") ? "\\" : "/";
  const files: StorageFileEntry[] = Object.values(virtualMap)
    .map((entry: VirtualStorageRecord): StorageFileEntry => {
      const kind = classifyStorageFilename(entry.name);
      const meta = kind === "recipe" ? extractRecipeMetadataFromText(entry.content) : {};
      return {
        name: entry.name,
        path: `${storagePath}${sep}${entry.name}`,
        sizeBytes: entry.sizeBytes,
        updatedAt: entry.updatedAt,
        kind,
        recipeId: meta.recipeId,
        recipeTitle: meta.recipeTitle
      };
    })
    .sort((a: StorageFileEntry, b: StorageFileEntry): number => b.updatedAt.localeCompare(a.updatedAt));

  const recipeFiles = files.filter((f: StorageFileEntry): boolean => f.kind === "recipe");
  const history = await getLocationHistory();
  if (storagePath && !history.some((h): boolean => h.path === storagePath)) {
    await recordLocationHistory(storagePath, recipeFiles.length);
  }

  return {
    platform: detectPlatform(),
    storagePath,
    canOpenSystemFolder: Boolean(api?.openStorageFolder),
    canChooseFolder: true,
    hasNativePicker: hasNativeFolderPicker(),
    previousStoragePath: hasPendingTransfer ? prevPath : undefined,
    previousFileCount,
    files,
    recipeFileCount: recipeFiles.length,
    locationHistory: await getLocationHistory()
  };
}

export async function writeRecipeToStorage(recipe: Recipe): Promise<void> {
  if (recipe.deletedAt) {
    await deleteRecipeFromStorage(recipe.id, recipe.title);
    return;
  }
  const filename = getRecipeStorageFilename(recipe);
  const info = await getStorageLocationInfo();
  for (const existing of info.files) {
    if (existing.recipeId === recipe.id && existing.name !== filename) {
      await deleteStorageFile(existing.name);
    }
  }
  await writeStorageFileText(filename, exportRecipeToJson(recipe));
}

export async function deleteRecipeFromStorage(recipeId: string, title?: string): Promise<void> {
  const info = await getStorageLocationInfo();
  const safeIdSuffix = `__${sanitizeStorageFilename(recipeId)}.recipe.json`;
  for (const existing of info.files) {
    if (existing.recipeId === recipeId || existing.name.endsWith(safeIdSuffix)) {
      await deleteStorageFile(existing.name);
    }
  }
  if (title) {
    await deleteStorageFile(getRecipeStorageFilename({ id: recipeId, title }));
  }
}

export async function writeLibraryMetadataToStorage(
  snapshot: Omit<LibraryMetadataSnapshot, "version" | "updatedAt">
): Promise<void> {
  const payload: LibraryMetadataSnapshot = {
    version: 1,
    updatedAt: new Date().toISOString(),
    ...snapshot
  };
  await writeStorageFileText(METADATA_FILENAME, JSON.stringify(payload, null, 2));
}

export function parseRecipeFromStorageText(filename: string, text: string): Recipe[] {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    const parsed = parsePlainTextRecipe(text);
    const fallbackTitle = filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
    const title =
      parsed.title && parsed.title !== "Untitled Recipe" ? parsed.title : fallbackTitle || "Imported Recipe";
    const nowIso = new Date().toISOString();
    return [
      normalizeRecipe({
        id: `recipe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        description: parsed.description,
        sourceUrl: parsed.sourceUrl,
        servings: parsed.servings || 4,
        prepMinutes: parsed.prepMinutes,
        cookMinutes: parsed.cookMinutes,
        totalMinutes: parsed.totalMinutes,
        ingredientGroups: parsed.ingredientGroups.map((group) => ({
          heading: group.heading,
          items: group.items.map((raw, idx) => ({ id: `ing-${idx + 1}`, raw, scalable: true }))
        })),
        directionGroups: parsed.directionGroups.map((group) => ({
          heading: group.heading,
          steps: group.steps.map((stepText, idx) => ({ id: `step-${idx + 1}`, text: stepText }))
        })),
        notes: parsed.notes,
        cookLog: [],
        courses: ["Dinner"],
        categories: [],
        collectionIds: [],
        tags: [],
        rating: 0,
        favorite: false,
        photoIds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
        schemaVersion: 1
      })
    ];
  }

  if (lower.endsWith(".json") || lower.endsWith(".jsonld")) {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed && parsed.format === "openrecipebook-recipe") {
      return [normalizeRecipe(importRecipeFromJson(text).recipe)];
    }
    if (parsed && ("@context" in parsed || parsed["@type"] === "Recipe")) {
      return parseSchemaRecipeJsonLd(parsed);
    }
    if (parsed && typeof parsed.title === "string") {
      return [normalizeRecipe(parsed as unknown as Recipe)];
    }
    return parseTandoorRecipesJson(parsed);
  }

  return [];
}

export async function syncLibraryWithStorage(existingRecipes: Recipe[]): Promise<SyncStorageResult> {
  const info = await getStorageLocationInfo(existingRecipes);
  const existingById = new Map<string, Recipe>(existingRecipes.map((r: Recipe): [string, Recipe] => [r.id, r]));
  const existingFileIds = new Set<string>();
  const importedRecipes: Recipe[] = [];

  for (const entry of info.files) {
    if (entry.kind !== "recipe") continue;
    const text = await readStorageFileText(entry.name);
    if (!text) continue;
    try {
      const parsedList = parseRecipeFromStorageText(entry.name, text);
      for (const parsed of parsedList) {
        existingFileIds.add(parsed.id);
        const current = existingById.get(parsed.id);
        if (!current) {
          importedRecipes.push(parsed);
          existingById.set(parsed.id, parsed);
        } else if (!current.deletedAt) {
          const diskTime = new Date(parsed.updatedAt).getTime();
          const dbTime = new Date(current.updatedAt).getTime();
          if (!isNaN(diskTime) && !isNaN(dbTime) && diskTime > dbTime + 1000) {
            importedRecipes.push(parsed);
            existingById.set(parsed.id, parsed);
          }
        }
      }
    } catch {
      // Skip unreadable file so startup continues safely
    }
  }

  const hasPendingTransfer = Boolean(info.previousStoragePath && info.previousStoragePath !== info.storagePath);
  if (hasPendingTransfer) {
    for (const id of Array.from(existingById.keys())) {
      if (!existingFileIds.has(id)) {
        existingById.delete(id);
      }
    }
  } else {
    for (const recipe of existingRecipes) {
      if (!recipe.deletedAt && !existingFileIds.has(recipe.id)) {
        await writeRecipeToStorage(recipe);
      }
    }
  }

  let restoredMetadata: LibraryMetadataSnapshot | null = null;
  if (info.files.some((f: StorageFileEntry): boolean => f.name === METADATA_FILENAME)) {
    const metaText = await readStorageFileText(METADATA_FILENAME);
    if (metaText) {
      try {
        const parsedMeta = JSON.parse(metaText) as LibraryMetadataSnapshot;
        if (parsedMeta && typeof parsedMeta === "object" && Array.isArray(parsedMeta.collections)) {
          restoredMetadata = parsedMeta;
        }
      } catch {
        // Ignore malformed metadata
      }
    }
  }

  return {
    importedRecipes,
    restoredMetadata,
    storageInfo: await getStorageLocationInfo(Array.from(existingById.values()))
  };
}

export async function openSystemStorageFolder(): Promise<{ ok: boolean; storagePath?: string; message?: string }> {
  const api = getNativeApi();
  if (api?.openStorageFolder) {
    try {
      const res = await api.openStorageFolder();
      return { ok: Boolean(res.ok), storagePath: res.storagePath, message: res.message || res.error };
    } catch (err: unknown) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }
  const path = await getVirtualStoragePath();
  return { ok: false, storagePath: path, message: `Storage folder path: ${path}` };
}

export async function changeSaveLocation(customPath?: string): Promise<ChangeSaveLocationResult> {
  const api = getNativeApi();
  if (api?.chooseStorageFolder) {
    const res = await api.chooseStorageFolder(customPath ? { targetPath: customPath } : undefined);
    if (res.canceled) return { ok: false, canceled: true };
    if (res.ok && res.storagePath) {
      await setVirtualStoragePath(res.storagePath);
      if (res.previousStoragePath) {
        await recordLocationHistory(res.previousStoragePath, res.previousFileCount);
      }
      await recordLocationHistory(res.storagePath);
      return {
        ok: true,
        storagePath: res.storagePath,
        previousStoragePath: res.previousStoragePath,
        previousFileCount: res.previousFileCount
      };
    }
    return { ok: false, error: res.error || "Could not switch save location" };
  }

  let nextPath = (customPath || "").trim();
  const win = getWindowRef();
  if (!nextPath) {
    if (win && typeof win.showDirectoryPicker === "function") {
      try {
        const picked = await win.showDirectoryPicker({ mode: "readwrite" });
        setBrowserDirHandles(picked, getActiveBrowserDirHandle());
        nextPath = picked.name || "Chosen Folder";
      } catch (err: unknown) {
        return err instanceof Error && err.name === "AbortError"
          ? { ok: false, canceled: true }
          : { ok: false, requiresPrompt: true };
      }
    } else {
      return { ok: false, requiresPrompt: true };
    }
  }

  const oldPath = await getVirtualStoragePath();
  const currentMap = await readVirtualFileMap();
  const locations = await readVirtualLocations();
  locations[oldPath] = { ...currentMap };

  if (oldPath !== nextPath) {
    await setVirtualPreviousPath(oldPath);
    await recordLocationHistory(oldPath, Object.keys(currentMap).length);
  }
  await recordLocationHistory(nextPath);
  await setVirtualStoragePath(nextPath);
  const existingNextMap = locations[nextPath] ? { ...locations[nextPath] } : {};
  locations[nextPath] = existingNextMap;
  await writeVirtualLocations(locations);
  await writeVirtualFileMap(existingNextMap);

  return {
    ok: true,
    storagePath: nextPath,
    previousStoragePath: oldPath !== nextPath ? oldPath : undefined,
    previousFileCount: oldPath !== nextPath ? Object.keys(currentMap).length : 0
  };
}

export async function transferFilesFromOldLocation(
  activeRecipes: Recipe[] = [],
  removeSource: boolean = false
): Promise<TransferStorageFilesResult> {
  const api = getNativeApi();
  if (api?.transferStorageFiles) {
    try {
      const res = await api.transferStorageFiles({ removeSource });
      if (res.ok) {
        for (const rec of activeRecipes) {
          if (!rec.deletedAt) await writeRecipeToStorage(rec);
        }
      }
      return res;
    } catch (err: unknown) {
      return {
        ok: false,
        transferredCount: 0,
        skippedCount: 0,
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }

  const fromPath = await getVirtualPreviousPath();
  const toPath = await getVirtualStoragePath();
  if (!fromPath || fromPath === toPath) {
    return { ok: true, transferredCount: 0, skippedCount: 0, fromPath, toPath };
  }

  const locations = await readVirtualLocations();
  const sourceMap = { ...(locations[fromPath] || {}) };
  const destMap = { ...(locations[toPath] || {}) };
  const activeHandle = getActiveBrowserDirHandle();
  const prevHandle = getPreviousBrowserDirHandle();

  let transferredCount = 0;
  let skippedCount = 0;
  for (const [name, record] of Object.entries(sourceMap)) {
    if (!record) {
      skippedCount += 1;
      continue;
    }
    destMap[name] = { ...record, updatedAt: new Date().toISOString() };
    await writeFileToDirectoryHandle(activeHandle, name, record.content);
    transferredCount += 1;
    if (removeSource) await deleteFileFromDirectoryHandle(prevHandle, name);
  }

  for (const recipe of activeRecipes) {
    if (recipe.deletedAt) continue;
    const filename = getRecipeStorageFilename(recipe);
    if (!destMap[filename]) {
      const json = exportRecipeToJson(recipe);
      destMap[filename] = {
        name: filename,
        content: json,
        sizeBytes: utf8ByteLength(json),
        updatedAt: recipe.updatedAt || new Date().toISOString()
      };
      await writeFileToDirectoryHandle(activeHandle, filename, json);
    }
  }

  if (removeSource) {
    locations[fromPath] = {};
    clearPreviousBrowserDirHandle();
  }
  locations[toPath] = destMap;
  await writeVirtualLocations(locations);
  await writeSettingValue(VIRTUAL_FILES_KEY, destMap);
  memoryVirtualFiles.clear();
  for (const [k, v] of Object.entries(destMap)) {
    memoryVirtualFiles.set(k, v);
  }
  await setVirtualPreviousPath("");

  return { ok: true, transferredCount, skippedCount, fromPath, toPath };
}

export async function dismissPendingLocationTransfer(): Promise<void> {
  clearPreviousBrowserDirHandle();
  await setVirtualPreviousPath("");
}

export async function chooseSystemStorageFolder(): Promise<ChangeSaveLocationResult> {
  return changeSaveLocation();
}
