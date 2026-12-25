import { unzipSync, strFromU8 } from "fflate";
import type { Recipe, Step, RecipeRating, IngredientGroup, DirectionGroup } from "../recipe/types";
import { normalizeRecipe } from "../recipe/normalize";
import { parseIsoDuration, unescapeHtmlEntities } from "./jsonldHelpers";

export interface ImportedPhotoRecord {
  id: string;
  recipeId: string;
  filename: string;
  blob: Uint8Array;
}

export interface ImportedRecipeKeeperResult {
  recipes: Recipe[];
  photos: ImportedPhotoRecord[];
  warnings: string[];
}

// Check if a line is an ingredient group heading
function isGroupHeading(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.endsWith(":") && trimmed.length < 50) return true;
  if (/^(for the|to serve|topping|filling|crust|glaze|dough|sauce|dressing)/i.test(trimmed) && trimmed.length < 50) {
    return true;
  }
  return false;
}

// Clean group heading by removing trailing colon
function cleanHeading(text: string): string {
  return text.trim().replace(/:$/, "").trim();
}

// Extract image reference from a recipe element or block
function extractImageRef(elementOrBlockText: string): string | null {
  const match = /<[^>]+(?:itemprop=["']image["']|class=["'][^"']*recipe-photo[^"']*["'])[^>]*(?:src|content)=["']([^"']+)["']/i.exec(elementOrBlockText) ||
    /<img[^>]+src=["']([^"']+)["']/i.exec(elementOrBlockText);
  if (!match) return null;

  const rawPath = match[1].trim();
  // Strip leading directory paths (e.g. images/photo.jpg -> photo.jpg)
  const filename = rawPath.replace(/^.*[\\/]/, "");
  return filename || null;
}

// Parse ingredient lines into grouped ingredient structures
function parseIngredientGroups(rawLines: string[]): IngredientGroup[] {
  const groups: IngredientGroup[] = [];
  let currentHeading: string | undefined = undefined;
  let currentItems: { id: string; raw: string; scalable: boolean }[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i].trim();
    if (!line) continue;

    if (isGroupHeading(line) && currentItems.length > 0) {
      groups.push({
        heading: currentHeading,
        items: currentItems
      });
      currentHeading = cleanHeading(line);
      currentItems = [];
    } else if (isGroupHeading(line) && currentItems.length === 0) {
      currentHeading = cleanHeading(line);
    } else {
      currentItems.push({
        id: `ing-${groups.length + 1}-${currentItems.length + 1}`,
        raw: line,
        scalable: true
      });
    }
  }

  if (currentItems.length > 0) {
    groups.push({
      heading: currentHeading,
      items: currentItems
    });
  }

  return groups.length > 0 ? groups : [{ items: [] }];
}

// Parse step lines into grouped direction structures
function parseDirectionGroups(rawSteps: string[]): DirectionGroup[] {
  const groups: DirectionGroup[] = [];
  let currentHeading: string | undefined = undefined;
  let currentSteps: Step[] = [];

  for (let i = 0; i < rawSteps.length; i += 1) {
    const text = rawSteps[i].trim();
    if (!text) continue;

    if (isGroupHeading(text) && currentSteps.length > 0) {
      groups.push({
        heading: currentHeading,
        steps: currentSteps
      });
      currentHeading = cleanHeading(text);
      currentSteps = [];
    } else if (isGroupHeading(text) && currentSteps.length === 0) {
      currentHeading = cleanHeading(text);
    } else {
      currentSteps.push({
        id: `step-${groups.length + 1}-${currentSteps.length + 1}`,
        text
      });
    }
  }

  if (currentSteps.length > 0) {
    groups.push({
      heading: currentHeading,
      steps: currentSteps
    });
  }

  return groups.length > 0 ? groups : [{ steps: [] }];
}

function stripHtmlTags(rawHtml: string): string {
  let out = "";
  let inTag = false;
  for (let idx = 0; idx < rawHtml.length; idx += 1) {
    const ch = rawHtml[idx];
    if (ch === "<") {
      inTag = true;
      out += " ";
    } else if (ch === ">") {
      inTag = false;
    } else if (!inTag) {
      out += ch;
    }
  }
  return unescapeHtmlEntities(out).replace(/\s+/g, " ").trim();
}

function splitRecipeBlocks(htmlText: string): string[] {
  const schemaBlocks = htmlText
    .split(/(?=<[^>]+itemtype=["'][^"']*schema\.org\/recipe)/i)
    .filter((block: string): boolean => /schema\.org\/recipe/i.test(block));
  if (schemaBlocks.length > 0) return schemaBlocks;

  const containerBlocks = htmlText
    .split(/(?=<(?:article\b|[^>]+class=["'][^"']*\brecipe(?:-content)?\b))/i)
    .filter((block: string): boolean => /<(?:article\b|[^>]+class=["'][^"']*\brecipe(?:-content)?\b)/i.test(block));
  return containerBlocks.length > 0 ? containerBlocks : [htmlText];
}

function extractTagTexts(block: string, pattern: RegExp): string[] {
  const items: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(block)) !== null) {
    const cleaned = stripHtmlTags(match[1]);
    if (cleaned) items.push(cleaned);
  }
  return items;
}

function splitMetadataList(raw: string | undefined, delimiter: RegExp): string[] {
  if (!raw) return [];
  return unescapeHtmlEntities(raw).split(delimiter).map((part: string): string => part.trim()).filter(Boolean);
}

// Parse an HTML document or snippet from Recipe Keeper
export function parseRecipeKeeperHtml(
  htmlText: string,
  imageLookup?: Map<string, Uint8Array>,
  outPhotos?: ImportedPhotoRecord[]
): Recipe[] {
  const blocksToParse = splitRecipeBlocks(htmlText);
  const parsedRecipes: Recipe[] = [];

  for (let index = 0; index < blocksToParse.length; index += 1) {
    const block = blocksToParse[index];
    const titleMatch =
      /<[^>]+itemprop=["']name["'][^>]*>([^<]+)<\/[^>]+>/i.exec(block) ||
      /<[^>]+class=["'][^"']*\brecipe-title\b[^"']*["'][^>]*>([^<]+)<\/[^>]+>/i.exec(block) ||
      /<h1[^>]*>([^<]+)<\/h1>/i.exec(block);
    const title = titleMatch ? unescapeHtmlEntities(titleMatch[1].trim()) : `Imported Recipe ${index + 1}`;

    const descMatch = /<[^>]+itemprop=["']description["'][^>]*>([^<]+)<\/[^>]+>/i.exec(block);
    const description = descMatch ? unescapeHtmlEntities(descMatch[1].trim()) : undefined;

    const yieldMatch = /<[^>]+itemprop=["']recipeYield["'][^>]*>([^<]+)<\/[^>]+>/i.exec(block);
    const servings = yieldMatch ? parseInt(/\d+/.exec(yieldMatch[1])?.[0] || "4", 10) : 4;

    const prepMatch = /<[^>]+itemprop=["']prepTime["'][^>]*(?:content=["']([^"']+)["']|>([^<]+)<)/i.exec(block);
    const prepMinutes = prepMatch ? parseIsoDuration((prepMatch[1] || prepMatch[2] || "").trim()) : undefined;

    const cookMatch = /<[^>]+itemprop=["']cookTime["'][^>]*(?:content=["']([^"']+)["']|>([^<]+)<)/i.exec(block);
    const cookMinutes = cookMatch ? parseIsoDuration((cookMatch[1] || cookMatch[2] || "").trim()) : undefined;

    const totalMatch = /<[^>]+itemprop=["']totalTime["'][^>]*(?:content=["']([^"']+)["']|>([^<]+)<)/i.exec(block);
    const totalMinutes = totalMatch ? parseIsoDuration((totalMatch[1] || totalMatch[2] || "").trim()) : undefined;

    const categoryMatch = /<[^>]+(?:itemprop=["']recipeCategory["']|class=["'][^"']*\bcourse\b[^"']*["'])[^>]*>([^<]+)<\/[^>]+>/i.exec(block);
    const courses = splitMetadataList(categoryMatch?.[1], /[,/]/);

    const keywordsMatch = /<[^>]+itemprop=["']keywords["'][^>]*(?:content=["']([^"']+)["']|>([^<]+)<)/i.exec(block);
    const tags = splitMetadataList(keywordsMatch?.[1] || keywordsMatch?.[2], /[,;]/);

    const rawIngredients = extractTagTexts(
      block,
      /<(?:li|p|div|span)[^>]+(?:itemprop=["']recipeIngredient[s]?["']|class=["'][^"']*\bingredient\b[^"']*["'])[^>]*>([\s\S]*?)<\/(?:li|p|div|span)>/gi
    );
    const rawSteps = extractTagTexts(
      block,
      /<(?:li|p|div)[^>]+(?:itemprop=["']recipeInstructions["']|class=["'][^"']*\b(?:instruction|step|direction)\b[^"']*["'])[^>]*>([\s\S]*?)<\/(?:li|p|div)>/gi
    );

    const ratingMatch = /<[^>]+(?:itemprop=["']ratingValue["']|class=["'][^"']*\brating\b[^"']*["'])[^>]*(?:content=["']([^"']+)["']|>([^<]+)<)/i.exec(block);
    let rating: RecipeRating = 0;
    if (ratingMatch) {
      const parsedRating = parseFloat((ratingMatch[1] || ratingMatch[2] || "").trim());
      if (!isNaN(parsedRating)) {
        rating = Math.min(5, Math.max(0, Math.round(parsedRating))) as RecipeRating;
      }
    }

    const notesMatch = /<[^>]+(?:class=["'][^"']*\bnotes\b[^"']*["']|itemprop=["']comment["'])[^>]*>([\s\S]*?)<\/(?:div|p|section)>/i.exec(block);
    const notes = notesMatch ? stripHtmlTags(notesMatch[1]) || undefined : undefined;

    const recipeId = `rk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const photoIds: string[] = [];

    const imageRef = extractImageRef(block);
    if (imageRef && imageLookup && outPhotos) {
      const lowerFile = imageRef.toLowerCase();
      if (imageLookup.has(lowerFile)) {
        const photoBlob = imageLookup.get(lowerFile)!;
        const photoId = `photo-${recipeId}-1`;
        photoIds.push(photoId);
        outPhotos.push({
          id: photoId,
          recipeId,
          filename: lowerFile,
          blob: photoBlob
        });
      }
    }

    const recipe: Recipe = {
      id: recipeId,
      title,
      description,
      servings: Math.max(1, servings),
      prepMinutes,
      cookMinutes,
      totalMinutes,
      ingredientGroups: parseIngredientGroups(rawIngredients),
      directionGroups: parseDirectionGroups(rawSteps),
      notes,
      cookLog: [],
      courses,
      categories: [],
      collectionIds: [],
      tags,
      rating,
      favorite: false,
      photoIds,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 1
    };

    parsedRecipes.push(normalizeRecipe(recipe));
  }

  return parsedRecipes;
}

// Unpack a Recipe Keeper zip archive containing one or many HTML files and photos
export function parseRecipeKeeperZip(zipBytes: Uint8Array): ImportedRecipeKeeperResult {
  const decompressed = unzipSync(zipBytes);
  const warnings: string[] = [];
  const photos: ImportedPhotoRecord[] = [];

  // Build case-insensitive image lookup map from archive
  const imageLookup = new Map<string, Uint8Array>();
  for (const [filePath, fileBytes] of Object.entries(decompressed)) {
    if (fileBytes.byteLength === 0 || filePath.includes("__MACOSX")) continue;
    const isImage = /\.(jpe?g|png|webp|gif|bmp)$/i.test(filePath);
    if (isImage) {
      const baseName = filePath.replace(/^.*[\\/]/, "").toLowerCase();
      imageLookup.set(baseName, fileBytes);
    }
  }

  // Find all HTML files in archive
  const htmlFiles = Object.keys(decompressed).filter((name: string): boolean => {
    return (
      (name.toLowerCase().endsWith(".html") || name.toLowerCase().endsWith(".htm")) &&
      !name.includes("__MACOSX")
    );
  });

  if (htmlFiles.length === 0) {
    throw new Error("Invalid Recipe Keeper export: no recipes.html or HTML files found");
  }

  const allRecipes: Recipe[] = [];

  for (const htmlFile of htmlFiles) {
    try {
      const htmlText = strFromU8(decompressed[htmlFile]);
      const fileRecipes = parseRecipeKeeperHtml(htmlText, imageLookup, photos);
      allRecipes.push(...fileRecipes);
    } catch {
      warnings.push(`Failed to parse HTML file: ${htmlFile}`);
    }
  }

  // Also include any standalone images not referenced in HTML
  for (const [name, blob] of imageLookup.entries()) {
    const alreadyIncluded = photos.some((p: ImportedPhotoRecord): boolean => p.filename === name);
    if (!alreadyIncluded) {
      photos.push({
        id: `photo-orphaned-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        recipeId: "",
        filename: name,
        blob
      });
    }
  }

  return {
    recipes: allRecipes,
    photos,
    warnings
  };
}
