import type {
  Collection,
  Combo,
  DictionaryIngredient,
  MealPlanEntry,
  Recipe,
  ShoppingList
} from "../recipe/types";
import type { ImportedPhotoRecord } from "../import/recipeKeeper";

export type StorageFileKind = "recipe" | "archive" | "text" | "metadata" | "other";

export interface StorageFileEntry {
  name: string;
  path: string;
  sizeBytes: number;
  updatedAt: string;
  kind: StorageFileKind;
  recipeId?: string;
  recipeTitle?: string;
}

export interface StorageLocationHistoryEntry {
  path: string;
  lastUsedAt: string;
  recipeCount?: number;
}

export interface StorageLocationInfo {
  platform: "desktop" | "android";
  storagePath: string;
  canOpenSystemFolder: boolean;
  canChooseFolder: boolean;
  hasNativePicker: boolean;
  previousStoragePath?: string;
  previousFileCount?: number;
  files: StorageFileEntry[];
  recipeFileCount: number;
  locationHistory?: StorageLocationHistoryEntry[];
}

export interface TransferStorageFilesResult {
  ok: boolean;
  transferredCount: number;
  skippedCount: number;
  fromPath?: string;
  toPath?: string;
  error?: string;
}

export interface ChangeSaveLocationResult {
  ok: boolean;
  storagePath?: string;
  previousStoragePath?: string;
  previousFileCount?: number;
  canceled?: boolean;
  requiresPrompt?: boolean;
  error?: string;
}

export interface LibraryMetadataSnapshot {
  version: number;
  updatedAt: string;
  collections: Collection[];
  mealPlan: MealPlanEntry[];
  shoppingLists: ShoppingList[];
  combos: Combo[];
  userIngredients: DictionaryIngredient[];
}

export interface AddStorageFilesResult {
  addedFiles: string[];
  importedRecipes: Recipe[];
  reviewCandidates: Recipe[];
  importedPhotos?: ImportedPhotoRecord[];
  errors: string[];
}

export interface SyncStorageResult {
  importedRecipes: Recipe[];
  restoredMetadata: LibraryMetadataSnapshot | null;
  storageInfo: StorageLocationInfo;
}

export interface NativeStorageInfoResponse {
  ok: boolean;
  platform?: "desktop" | "android";
  storagePath?: string;
  canOpenSystemFolder?: boolean;
  canChooseFolder?: boolean;
  previousStoragePath?: string;
  previousFileCount?: number;
  files?: StorageFileEntry[];
  locationHistory?: StorageLocationHistoryEntry[];
  error?: string;
}

export interface NativePickedFile {
  name: string;
  contentBase64: string;
  sizeBytes?: number;
}

export interface NativeApiBridge {
  isElectron?: boolean;
  isDesktop?: boolean;
  isAndroid?: boolean;
  getStorageInfo?: () => Promise<NativeStorageInfoResponse>;
  getLocationHistory?: () => Promise<StorageLocationHistoryEntry[]>;
  openStorageFolder?: () => Promise<{ ok: boolean; storagePath?: string; message?: string; error?: string }>;
  chooseStorageFolder?: (options?: { targetPath?: string }) => Promise<{
    ok: boolean;
    storagePath?: string;
    previousStoragePath?: string;
    previousFileCount?: number;
    canceled?: boolean;
    error?: string;
  }>;
  transferStorageFiles?: (options?: { removeSource?: boolean; fromPath?: string }) => Promise<TransferStorageFilesResult>;
  writeStorageFile?: (filename: string, content: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  writeStorageFileBase64?: (
    filename: string,
    base64Data: string
  ) => Promise<{ ok: boolean; path?: string; error?: string }>;
  readStorageFile?: (filename: string) => Promise<{ ok: boolean; content?: string; error?: string }>;
  deleteStorageFile?: (filename: string) => Promise<{ ok: boolean; error?: string }>;
  pickAndAddFiles?: () => Promise<{
    ok: boolean;
    canceled?: boolean;
    files?: NativePickedFile[];
    error?: string;
  }>;
  saveExportFile?: (options: {
    defaultName: string;
    mimeType: string;
    base64Data: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<{ ok: boolean; canceled?: boolean; savedPath?: string; error?: string }>;
  printHtmlDocument?: (options: { title: string; html: string }) => Promise<{ ok: boolean; error?: string }>;
  saveFileDialog?: (options: {
    defaultName?: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<string | null>;
  fetchPage?: (url: string) => Promise<{ ok: boolean; html?: string; finalUrl?: string; status?: number; error?: string }>;
  fetchImage?: (url: string) => Promise<{ ok: boolean; base64Data?: string; mimeType?: string }>;
}

export interface AndroidBridgeGlobal {
  getStorageInfo?: () => string;
  getLocationHistory?: () => string;
  openStorageFolder?: () => string;
  writeStorageFile?: (filename: string, content: string) => string;
  writeStorageFileBase64?: (filename: string, base64Data: string) => string;
  readStorageFile?: (filename: string) => string;
  deleteStorageFile?: (filename: string) => string;
}

export interface VirtualStorageRecord {
  name: string;
  content: string;
  sizeBytes: number;
  updatedAt: string;
}

export const METADATA_FILENAME = "library-metadata.json";
