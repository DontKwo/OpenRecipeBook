import type { Recipe } from "../recipe/types";
import {
  METADATA_FILENAME,
  type AndroidBridgeGlobal,
  type NativeApiBridge,
  type NativePickedFile,
  type NativeStorageInfoResponse,
  type StorageFileKind,
  type StorageLocationHistoryEntry,
  type TransferStorageFilesResult
} from "./storageTypes";

interface TauriInternalsWindow {
  __TAURI_INTERNALS__?: {
    invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
}

export type BridgeWindow = Window &
  TauriInternalsWindow & {
    nativeApi?: NativeApiBridge;
    AndroidBridge?: AndroidBridgeGlobal;
    showDirectoryPicker?: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle>;
  };

let cachedTauriBridge: NativeApiBridge | null = null;

export function getWindowRef(): BridgeWindow | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window as BridgeWindow;
}

function buildTauriBridge(invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>): NativeApiBridge {
  return {
    isDesktop: true,
    getStorageInfo: (): Promise<NativeStorageInfoResponse> => invoke("get_storage_info"),
    getLocationHistory: (): Promise<StorageLocationHistoryEntry[]> => invoke("get_location_history"),
    openStorageFolder: (): Promise<{ ok: boolean; storagePath?: string; message?: string; error?: string }> =>
      invoke("open_storage_folder"),
    chooseStorageFolder: (options?: { targetPath?: string }) =>
      invoke("choose_storage_folder", { targetPath: options?.targetPath ?? null }),
    transferStorageFiles: (options?: { removeSource?: boolean; fromPath?: string }): Promise<TransferStorageFilesResult> =>
      invoke("transfer_storage_files", {
        removeSource: Boolean(options?.removeSource),
        fromPath: options?.fromPath ?? null
      }),
    writeStorageFile: (filename: string, content: string): Promise<{ ok: boolean; path?: string; error?: string }> =>
      invoke("write_storage_file", { filename, content }),
    writeStorageFileBase64: (
      filename: string,
      base64Data: string
    ): Promise<{ ok: boolean; path?: string; error?: string }> =>
      invoke("write_storage_file_base64", { filename, base64Data }),
    readStorageFile: (filename: string): Promise<{ ok: boolean; content?: string; error?: string }> =>
      invoke("read_storage_file", { filename }),
    deleteStorageFile: (filename: string): Promise<{ ok: boolean; error?: string }> =>
      invoke("delete_storage_file", { filename }),
    pickAndAddFiles: (): Promise<{ ok: boolean; canceled?: boolean; files?: NativePickedFile[]; error?: string }> =>
      invoke("pick_and_add_files"),
    saveExportFile: (options) =>
      invoke("save_export_file", {
        defaultName: options.defaultName,
        mimeType: options.mimeType,
        base64Data: options.base64Data,
        filters: options.filters ?? null
      }),
    saveFileDialog: (options): Promise<string | null> =>
      invoke("save_file_dialog", {
        defaultName: options.defaultName ?? null,
        filters: options.filters ?? null
      }),
    fetchPage: (url: string) => invoke("fetch_page", { url }),
    fetchImage: (url: string) => invoke("fetch_image", { url })
  };
}

export function getNativeApi(): NativeApiBridge | null {
  const win = getWindowRef();
  if (!win) return null;
  if (win.nativeApi) {
    return win.nativeApi;
  }
  const tauriInvoke = win.__TAURI_INTERNALS__?.invoke;
  if (typeof tauriInvoke === "function") {
    if (!cachedTauriBridge) {
      cachedTauriBridge = buildTauriBridge(tauriInvoke);
    }
    return cachedTauriBridge;
  }
  if (win.AndroidBridge?.getStorageInfo) {
    const bridge = win.AndroidBridge;
    return {
      isAndroid: true,
      isDesktop: false,
      getStorageInfo: async (): Promise<NativeStorageInfoResponse> =>
        JSON.parse(bridge.getStorageInfo?.() || '{"ok":false}'),
      openStorageFolder: async (): Promise<{ ok: boolean; storagePath?: string; message?: string; error?: string }> =>
        JSON.parse(bridge.openStorageFolder?.() || '{"ok":false}'),
      writeStorageFile: async (filename: string, content: string): Promise<{ ok: boolean; path?: string; error?: string }> =>
        JSON.parse(bridge.writeStorageFile?.(filename, content) || '{"ok":false}'),
      writeStorageFileBase64: async (filename: string, base64Data: string): Promise<{ ok: boolean; path?: string; error?: string }> =>
        JSON.parse(bridge.writeStorageFileBase64?.(filename, base64Data) || '{"ok":false}'),
      readStorageFile: async (filename: string): Promise<{ ok: boolean; content?: string; error?: string }> =>
        JSON.parse(bridge.readStorageFile?.(filename) || '{"ok":false}'),
      deleteStorageFile: async (filename: string): Promise<{ ok: boolean; error?: string }> =>
        JSON.parse(bridge.deleteStorageFile?.(filename) || '{"ok":false}')
    };
  }
  return null;
}

export function isBrowserDemoMode(): boolean {
  const win = getWindowRef();
  if (!win) return false;
  return !win.nativeApi && !win.__TAURI_INTERNALS__?.invoke && !win.AndroidBridge;
}

export function detectPlatform(): "desktop" | "android" {
  const win = getWindowRef();
  if (win?.nativeApi?.isAndroid || win?.AndroidBridge) {
    return "android";
  }
  if (typeof navigator !== "undefined" && /android/i.test(navigator.userAgent)) {
    return "android";
  }
  return "desktop";
}

export function hasNativeFolderPicker(): boolean {
  const api = getNativeApi();
  if (api?.chooseStorageFolder) return true;
  const win = getWindowRef();
  return Boolean(win && typeof win.showDirectoryPicker === "function");
}

export function sanitizeStorageFilename(rawName: string): string {
  let stripped = rawName.replace(/[/\\]/g, "_").replace(/\.\./g, "");
  stripped = stripped.replace(/[<>:"|?*\x00-\x1F]/g, "_").trim();
  return stripped || `recipe-${Date.now()}.recipe.json`;
}

export function slugifyRecipeTitle(title: string): string {
  let slug = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-");
  slug = slug.replace(/^-+|-+$/g, "").slice(0, 48);
  return slug || "recipe";
}

export function getRecipeStorageFilename(recipe: Pick<Recipe, "id" | "title">): string {
  const safeId = sanitizeStorageFilename(recipe.id);
  const slug = slugifyRecipeTitle(recipe.title);
  return `${slug}__${safeId}.recipe.json`;
}

export function classifyStorageFilename(filename: string): StorageFileKind {
  const lower = filename.toLowerCase();
  if (lower === METADATA_FILENAME) return "metadata";
  if (lower.endsWith(".recipe.json") || lower.endsWith(".json") || lower.endsWith(".jsonld")) {
    return "recipe";
  }
  if (lower.endsWith(".zip") || lower.endsWith(".paprikarecipes")) {
    return "archive";
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return "text";
  }
  return "other";
}

export function extractRecipeMetadataFromText(text: string): { recipeId?: string; recipeTitle?: string } {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed && parsed.format === "openrecipebook-recipe" && parsed.recipe && typeof parsed.recipe === "object") {
      const rec = parsed.recipe as Record<string, unknown>;
      return {
        recipeId: typeof rec.id === "string" ? rec.id : undefined,
        recipeTitle: typeof rec.title === "string" ? rec.title : undefined
      };
    }
    if (parsed && typeof parsed.title === "string") {
      return {
        recipeId: typeof parsed.id === "string" ? parsed.id : undefined,
        recipeTitle: parsed.title
      };
    }
    if (parsed && typeof parsed.name === "string") {
      return { recipeTitle: parsed.name };
    }
  } catch {
    // Ignore non-JSON payloads
  }
  return {};
}
