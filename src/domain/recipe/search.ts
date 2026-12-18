import MiniSearch from "minisearch";
import type { Recipe } from "./types";

export interface SearchFilters {
  course?: string;
  category?: string;
  collectionId?: string;
  onlyFavorites?: boolean;
  minRating?: number;
  maxMinutes?: number;
  hasPhoto?: boolean;
}

export type SortField = "recentAdded" | "recentEdited" | "title" | "rating" | "totalTime";

interface SearchIndexDocument {
  id: string;
  title: string;
  ingredientsText: string;
  tagsText: string;
  notesText: string;
  sourceText: string;
  coursesText: string;
  categoriesText: string;
}

export class RecipeSearchEngine {
  private miniSearch: MiniSearch<SearchIndexDocument>;
  private indexedCount = 0;
  private cachedRecipesRef: Recipe[] | null = null;
  private queryCache = new Map<string, Recipe[]>();

  constructor() {
    this.miniSearch = new MiniSearch({
      fields: ["title", "ingredientsText", "tagsText", "notesText", "sourceText", "coursesText", "categoriesText"],
      storeFields: ["id"],
      searchOptions: {
        boost: { title: 3, ingredientsText: 2 },
        fuzzy: 0.2,
        prefix: true
      }
    });
  }

  public indexRecipes(recipes: Recipe[]): void {
    if (this.indexedCount > 0) {
      this.miniSearch.removeAll();
    }
    this.queryCache.clear();
    this.cachedRecipesRef = recipes;
    const documents: SearchIndexDocument[] = recipes.map((recipe: Recipe): SearchIndexDocument => {
      const ingredientLines: string[] = [];
      for (const group of recipe.ingredientGroups) {
        for (const item of group.items) {
          ingredientLines.push(item.raw);
        }
      }

      return {
        id: recipe.id,
        title: recipe.title,
        ingredientsText: ingredientLines.join(" "),
        tagsText: recipe.tags.join(" "),
        notesText: recipe.notes || "",
        sourceText: `${recipe.sourceName || ""} ${recipe.sourceUrl || ""}`,
        coursesText: recipe.courses.join(" "),
        categoriesText: recipe.categories.join(" ")
      };
    });

    this.miniSearch.addAll(documents);
    this.indexedCount = documents.length;
  }

  public queryRecipes(
    recipes: Recipe[],
    searchQuery: string,
    filters: SearchFilters = {},
    sortBy: SortField = "recentAdded"
  ): Recipe[] {
    if (recipes !== this.cachedRecipesRef) {
      this.queryCache.clear();
      this.cachedRecipesRef = recipes;
    }
    const cacheKey = `${searchQuery}\0${sortBy}\0${filters.course || ""}\0${filters.category || ""}\0${filters.collectionId || ""}\0${filters.onlyFavorites ? 1 : 0}\0${filters.minRating || 0}\0${filters.maxMinutes || 0}\0${filters.hasPhoto ? 1 : 0}`;
    const cached = this.queryCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    let matchingIds: Set<string> | null = null;
    const trimmedQuery = searchQuery.trim();
    if (trimmedQuery.length > 0) {
      const searchResults = this.miniSearch.search(trimmedQuery);
      matchingIds = new Set(searchResults.map((result): string => result.id));
    }

    // Filter
    const filteredList = recipes.filter((recipe: Recipe): boolean => {
      if (matchingIds && !matchingIds.has(recipe.id)) {
        return false;
      }
      if (filters.onlyFavorites && !recipe.favorite) {
        return false;
      }
      if (filters.minRating && recipe.rating < filters.minRating) {
        return false;
      }
      if (filters.maxMinutes && recipe.totalMinutes && recipe.totalMinutes > filters.maxMinutes) {
        return false;
      }
      if (filters.hasPhoto && recipe.photoIds.length === 0) {
        return false;
      }
      if (filters.course && !recipe.courses.includes(filters.course)) {
        return false;
      }
      if (filters.category && !recipe.categories.includes(filters.category)) {
        return false;
      }
      if (filters.collectionId && !recipe.collectionIds.includes(filters.collectionId)) {
        return false;
      }
      return true;
    });

    const timestampCache = new Map<string, number>();
    const parseTimestamp = (iso: string): number => {
      let ts = timestampCache.get(iso);
      if (ts === undefined) {
        ts = Date.parse(iso);
        timestampCache.set(iso, ts);
      }
      return ts;
    };

    // Sort
    filteredList.sort((a: Recipe, b: Recipe): number => {
      switch (sortBy) {
        case "recentAdded":
          return parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt);
        case "recentEdited":
          return parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt);
        case "title":
          return a.title.localeCompare(b.title);
        case "rating":
          return b.rating - a.rating;
        case "totalTime":
          return (a.totalMinutes || 9999) - (b.totalMinutes || 9999);
        default:
          return 0;
      }
    });

    if (this.queryCache.size >= 128) {
      const oldest = this.queryCache.keys().next().value;
      if (oldest !== undefined) this.queryCache.delete(oldest);
    }
    this.queryCache.set(cacheKey, filteredList);
    return filteredList;
  }
}
