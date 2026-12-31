import { importBackupZip } from "../export/ownFormat";
import { parsePaprikaRecipesZip } from "../import/paprika";
import { parseRecipeKeeperZip } from "../import/recipeKeeper";
import { parseMealieRecipesZip } from "../import/serverExports";
import { parseRecipeFromStorageText, writeRecipeToStorage } from "./folderSync";
import {
  getNativeApi,
  getRecipeStorageFilename,
  sanitizeStorageFilename
} from "./storageBridge";
import type { AddStorageFilesResult } from "./storageTypes";
import { writeStorageBinary, writeStorageFileText } from "./virtualStorage";

function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(base64, "base64"));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes);
}

async function processRawFilePayload(
  rawName: string,
  bytes: Uint8Array,
  result: AddStorageFilesResult
): Promise<void> {
  const safeName = sanitizeStorageFilename(rawName);
  const lower = safeName.toLowerCase();

  try {
    if (lower.endsWith(".zip") || lower.endsWith(".paprikarecipes")) {
      await writeStorageBinary(safeName, bytes);
      result.addedFiles.push(safeName);
      if (lower.endsWith(".paprikarecipes")) {
        result.reviewCandidates.push(...parsePaprikaRecipesZip(bytes));
      } else {
        try {
          const rk = parseRecipeKeeperZip(bytes);
          result.reviewCandidates.push(...rk.recipes);
          if (rk.photos.length > 0) {
            result.importedPhotos = [...(result.importedPhotos || []), ...rk.photos];
          }
        } catch {
          const mealieRecipes = parseMealieRecipesZip(bytes);
          if (mealieRecipes.length > 0) {
            result.reviewCandidates.push(...mealieRecipes);
          } else {
            result.reviewCandidates.push(...importBackupZip(bytes).recipes);
          }
        }
      }
      return;
    }

    const text = decodeUtf8(bytes);
    if (lower.endsWith(".json") || lower.endsWith(".jsonld") || lower.endsWith(".txt") || lower.endsWith(".md")) {
      const parsedRecipes = parseRecipeFromStorageText(safeName, text);
      if (parsedRecipes.length > 0) {
        for (const rec of parsedRecipes) {
          await writeRecipeToStorage(rec);
          result.importedRecipes.push(rec);
        }
        result.addedFiles.push(
          parsedRecipes.length === 1 ? getRecipeStorageFilename(parsedRecipes[0]) : safeName
        );
      } else {
        await writeStorageFileText(safeName, text);
        result.addedFiles.push(safeName);
      }
      return;
    }

    await writeStorageBinary(safeName, bytes);
    result.addedFiles.push(safeName);
  } catch (err: unknown) {
    result.errors.push(`${safeName}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export async function addFilesToStorage(files: File[]): Promise<AddStorageFilesResult> {
  const result: AddStorageFilesResult = {
    addedFiles: [],
    importedRecipes: [],
    reviewCandidates: [],
    errors: []
  };

  for (const file of files) {
    const buffer = await file.arrayBuffer();
    await processRawFilePayload(file.name, new Uint8Array(buffer), result);
  }

  return result;
}

export async function pickAndAddNativeFiles(): Promise<AddStorageFilesResult | null> {
  const api = getNativeApi();
  if (!api?.pickAndAddFiles) {
    return null;
  }
  const picked = await api.pickAndAddFiles();
  if (picked.canceled || !picked.ok || !picked.files) {
    return {
      addedFiles: [],
      importedRecipes: [],
      reviewCandidates: [],
      errors: picked.error ? [picked.error] : []
    };
  }
  const result: AddStorageFilesResult = {
    addedFiles: [],
    importedRecipes: [],
    reviewCandidates: [],
    errors: []
  };
  for (const entry of picked.files) {
    await processRawFilePayload(entry.name, base64ToUint8Array(entry.contentBase64), result);
  }
  return result;
}
