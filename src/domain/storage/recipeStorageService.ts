export type {
  StorageFileKind,
  StorageFileEntry,
  StorageLocationHistoryEntry,
  StorageLocationInfo,
  TransferStorageFilesResult,
  ChangeSaveLocationResult,
  LibraryMetadataSnapshot,
  AddStorageFilesResult,
  SyncStorageResult,
  NativeApiBridge,
  NativeStorageInfoResponse
} from "./storageTypes";

export {
  getNativeApi,
  isBrowserDemoMode,
  detectPlatform,
  hasNativeFolderPicker,
  sanitizeStorageFilename,
  slugifyRecipeTitle,
  getRecipeStorageFilename,
  classifyStorageFilename
} from "./storageBridge";

export {
  getLocationHistory,
  recordLocationHistory,
  readStorageFileText,
  writeStorageFileText,
  deleteStorageFile,
  clearVirtualStorageMemoryForTests
} from "./virtualStorage";

export {
  getStorageLocationInfo,
  writeRecipeToStorage,
  deleteRecipeFromStorage,
  writeLibraryMetadataToStorage,
  parseRecipeFromStorageText,
  syncLibraryWithStorage,
  openSystemStorageFolder,
  changeSaveLocation,
  transferFilesFromOldLocation,
  dismissPendingLocationTransfer,
  chooseSystemStorageFolder
} from "./folderSync";

export { addFilesToStorage, pickAndAddNativeFiles } from "./storageFileIngest";
