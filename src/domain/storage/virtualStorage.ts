import { db } from "../../data/db";
import { uint8ArrayToBase64 } from "../export/fileSaveService";
import {
  detectPlatform,
  extractRecipeMetadataFromText,
  getNativeApi,
  isBrowserDemoMode,
  sanitizeStorageFilename
} from "./storageBridge";
import type { StorageLocationHistoryEntry, VirtualStorageRecord } from "./storageTypes";

export const VIRTUAL_FILES_KEY = "virtualStorageFiles";
const VIRTUAL_PATH_KEY = "virtualStoragePath";
const VIRTUAL_PREV_PATH_KEY = "virtualPreviousStoragePath";
const VIRTUAL_LOCATIONS_KEY = "virtualStorageLocations";
const VIRTUAL_LOCATION_HISTORY_KEY = "virtualLocationHistory";
const DEFAULT_DESKTOP_FALLBACK_PATH = "Documents\\OpenRecipeBook\\recipes";
const DEFAULT_ANDROID_FALLBACK_PATH = "Android/data/org.openrecipebook.app/files/recipes";

export const memoryVirtualFiles = new Map<string, VirtualStorageRecord>();
export const memoryVirtualLocations = new Map<string, Record<string, VirtualStorageRecord>>();
export const memoryLocationHistory: StorageLocationHistoryEntry[] = [];
let memoryVirtualPath = "";
let memoryPreviousPath = "";
let activeBrowserDirHandle: FileSystemDirectoryHandle | null = null;
let previousBrowserDirHandle: FileSystemDirectoryHandle | null = null;

export function getActiveBrowserDirHandle(): FileSystemDirectoryHandle | null {
  return activeBrowserDirHandle;
}

export function setBrowserDirHandles(
  active: FileSystemDirectoryHandle | null,
  previous: FileSystemDirectoryHandle | null
): void {
  activeBrowserDirHandle = active;
  previousBrowserDirHandle = previous;
}

export function getPreviousBrowserDirHandle(): FileSystemDirectoryHandle | null {
  return previousBrowserDirHandle;
}

export function clearPreviousBrowserDirHandle(): void {
  previousBrowserDirHandle = null;
}

export async function readSettingValue<T>(key: string): Promise<T | null> {
  if (typeof indexedDB !== "undefined") {
    try {
      const setting = await db.settings.get(key);
      if (setting && setting.value !== undefined) {
        return setting.value as T;
      }
    } catch {
      // Ignore IndexedDB unavailability
    }
  }
  return null;
}

export async function writeSettingValue(key: string, value: unknown): Promise<void> {
  if (typeof indexedDB !== "undefined") {
    try {
      await db.settings.put({ key, value });
    } catch {
      // Ignore IndexedDB unavailability
    }
  }
}

export async function readVirtualLocations(): Promise<Record<string, Record<string, VirtualStorageRecord>>> {
  const stored = await readSettingValue<Record<string, Record<string, VirtualStorageRecord>>>(VIRTUAL_LOCATIONS_KEY);
  if (stored && typeof stored === "object") {
    return stored;
  }
  const out: Record<string, Record<string, VirtualStorageRecord>> = {};
  for (const [locPath, files] of memoryVirtualLocations.entries()) {
    out[locPath] = { ...files };
  }
  return out;
}

export async function writeVirtualLocations(
  locations: Record<string, Record<string, VirtualStorageRecord>>
): Promise<void> {
  memoryVirtualLocations.clear();
  for (const [locPath, files] of Object.entries(locations)) {
    memoryVirtualLocations.set(locPath, { ...files });
  }
  await writeSettingValue(VIRTUAL_LOCATIONS_KEY, locations);
}

export async function readVirtualFileMap(): Promise<Record<string, VirtualStorageRecord>> {
  const stored = await readSettingValue<Record<string, VirtualStorageRecord>>(VIRTUAL_FILES_KEY);
  if (stored && typeof stored === "object") {
    return stored;
  }
  const result: Record<string, VirtualStorageRecord> = {};
  for (const [k, v] of memoryVirtualFiles.entries()) {
    result[k] = v;
  }
  return result;
}

export async function writeVirtualFileMap(fileMap: Record<string, VirtualStorageRecord>): Promise<void> {
  memoryVirtualFiles.clear();
  for (const [k, v] of Object.entries(fileMap)) {
    memoryVirtualFiles.set(k, v);
  }
  await writeSettingValue(VIRTUAL_FILES_KEY, fileMap);
  const currentPath = await getVirtualStoragePath();
  const locations = await readVirtualLocations();
  locations[currentPath] = { ...fileMap };
  await writeVirtualLocations(locations);
}

export async function getLocationHistory(): Promise<StorageLocationHistoryEntry[]> {
  const api = getNativeApi();
  if (api?.getLocationHistory) {
    try {
      const res = await api.getLocationHistory();
      if (Array.isArray(res)) return res;
    } catch {
      // Fall through to cached location history
    }
  }
  const stored = await readSettingValue<StorageLocationHistoryEntry[]>(VIRTUAL_LOCATION_HISTORY_KEY);
  if (Array.isArray(stored)) {
    return stored;
  }
  return [...memoryLocationHistory];
}

export async function recordLocationHistory(path: string, recipeCount?: number): Promise<void> {
  const trimmed = path.trim();
  if (!trimmed) return;
  const current = await getLocationHistory();
  const updated: StorageLocationHistoryEntry[] = [
    {
      path: trimmed,
      lastUsedAt: new Date().toISOString(),
      recipeCount
    },
    ...current.filter((item: StorageLocationHistoryEntry): boolean => item.path !== trimmed)
  ].slice(0, 20);

  memoryLocationHistory.length = 0;
  memoryLocationHistory.push(...updated);
  await writeSettingValue(VIRTUAL_LOCATION_HISTORY_KEY, updated);
}

export async function getVirtualStoragePath(): Promise<string> {
  const stored = await readSettingValue<string>(VIRTUAL_PATH_KEY);
  if (typeof stored === "string" && stored.trim()) {
    return stored;
  }
  if (memoryVirtualPath) {
    return memoryVirtualPath;
  }
  if (isBrowserDemoMode()) {
    return "Browser Storage (IndexedDB)";
  }
  return detectPlatform() === "android" ? DEFAULT_ANDROID_FALLBACK_PATH : DEFAULT_DESKTOP_FALLBACK_PATH;
}

export async function setVirtualStoragePath(nextPath: string): Promise<void> {
  memoryVirtualPath = nextPath;
  await writeSettingValue(VIRTUAL_PATH_KEY, nextPath);
}

export async function getVirtualPreviousPath(): Promise<string> {
  const stored = await readSettingValue<string>(VIRTUAL_PREV_PATH_KEY);
  if (typeof stored === "string") {
    return stored;
  }
  return memoryPreviousPath;
}

export async function setVirtualPreviousPath(prevPath: string): Promise<void> {
  memoryPreviousPath = prevPath;
  await writeSettingValue(VIRTUAL_PREV_PATH_KEY, prevPath);
}

export async function writeFileToDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle | null,
  filename: string,
  payload: string | Uint8Array
): Promise<void> {
  if (!dirHandle) return;
  try {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(typeof payload === "string" ? payload : new Uint8Array(payload));
    await writable.close();
  } catch {
    // Ignore browser handle permission revocation
  }
}

export async function deleteFileFromDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle | null,
  filename: string
): Promise<void> {
  if (!dirHandle) return;
  try {
    await dirHandle.removeEntry(filename);
  } catch {
    // Ignore missing entry or permission error
  }
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export async function readStorageFileText(filename: string): Promise<string | null> {
  const safeName = sanitizeStorageFilename(filename);
  const api = getNativeApi();
  if (api?.readStorageFile) {
    try {
      const res = await api.readStorageFile(safeName);
      if (res.ok && typeof res.content === "string") {
        return res.content;
      }
    } catch {
      return null;
    }
  }
  const virtualMap = await readVirtualFileMap();
  return virtualMap[safeName]?.content ?? null;
}

export async function writeStorageFileText(filename: string, content: string): Promise<boolean> {
  const safeName = sanitizeStorageFilename(filename);
  const api = getNativeApi();
  if (api?.writeStorageFile) {
    try {
      const res = await api.writeStorageFile(safeName, content);
      if (res.ok) return true;
    } catch {
      return false;
    }
  }
  const virtualMap = await readVirtualFileMap();
  virtualMap[safeName] = {
    name: safeName,
    content,
    sizeBytes: utf8ByteLength(content),
    updatedAt: new Date().toISOString()
  };
  await writeVirtualFileMap(virtualMap);
  await writeFileToDirectoryHandle(activeBrowserDirHandle, safeName, content);
  return true;
}

export async function writeStorageBinary(filename: string, bytes: Uint8Array): Promise<boolean> {
  const safeName = sanitizeStorageFilename(filename);
  const api = getNativeApi();
  if (api?.writeStorageFileBase64) {
    try {
      const res = await api.writeStorageFileBase64(safeName, uint8ArrayToBase64(bytes));
      if (res.ok) return true;
    } catch {
      return false;
    }
  }
  const virtualMap = await readVirtualFileMap();
  virtualMap[safeName] = {
    name: safeName,
    content: `[binary:${bytes.length}]`,
    sizeBytes: bytes.length,
    updatedAt: new Date().toISOString()
  };
  await writeVirtualFileMap(virtualMap);
  await writeFileToDirectoryHandle(activeBrowserDirHandle, safeName, bytes);
  return true;
}

export async function deleteStorageFile(filename: string): Promise<{ ok: boolean; recipeId?: string }> {
  const safeName = sanitizeStorageFilename(filename);
  const existingText = await readStorageFileText(safeName);
  const meta = existingText ? extractRecipeMetadataFromText(existingText) : {};

  const api = getNativeApi();
  if (api?.deleteStorageFile) {
    try {
      const res = await api.deleteStorageFile(safeName);
      return { ok: Boolean(res.ok), recipeId: meta.recipeId };
    } catch {
      return { ok: false };
    }
  }

  const virtualMap = await readVirtualFileMap();
  if (virtualMap[safeName]) {
    delete virtualMap[safeName];
    await writeVirtualFileMap(virtualMap);
  }
  await deleteFileFromDirectoryHandle(activeBrowserDirHandle, safeName);
  return { ok: true, recipeId: meta.recipeId };
}

export function clearVirtualStorageMemoryForTests(): void {
  memoryVirtualFiles.clear();
  memoryVirtualLocations.clear();
  memoryLocationHistory.length = 0;
  memoryVirtualPath = "";
  memoryPreviousPath = "";
  activeBrowserDirHandle = null;
  previousBrowserDirHandle = null;
}
