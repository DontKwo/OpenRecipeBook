# System Architecture

OpenRecipeBook is a local-first personal recipe manager built from a single TypeScript and React codebase targeting Windows, macOS, Linux, and Android.

## Core components

| Component | Details | Source |
|:---|:---|:---|
| Frontend application | Vite, React 18, TypeScript, CSS Modules, and Dexie.js IndexedDB caching | [theme.css](../src/styles/theme.css), [db.ts](../src/data/db.ts) |
| Branding configuration | Centralized app names, package IDs, and repository URLs | [brand.ts](../src/config/brand.ts) |
| On-disk recipe storage | Individual `.recipe.json` files alongside `library-metadata.json` | [recipeStorageService.ts](../src/domain/storage/recipeStorageService.ts) |
| Desktop hosts | Windows C# host and macOS/Linux Python loopback host exposing `/api/native/*` | [build_desktop_exe.cjs](../scripts/build_desktop_exe.cjs), [unix_host.py](../scripts/unix_host.py), [build_desktop_unix.cjs](../scripts/build_desktop_unix.cjs) |
| Android container | Native Android Gradle app loading static assets over `WebViewAssetLoader` | [MainActivity.java](../android/app/src/main/java/org/openrecipebook/app/MainActivity.java) |

## Architectural decisions

1. **D-001 Technology stack**: Chose Vite, React 18, TypeScript, Dexie.js, CSS Modules, and Vitest for fast offline startup and DOM-free domain testing.
2. **D-002 Branding isolation**: Centralized display strings and package IDs in [brand.ts](../src/config/brand.ts) so rebranding updates stay localized.
3. **D-003 Android WebView container**: Chose AndroidX `WebViewAssetLoader` for native Share Sheet intake and URL importing inside a signed APK without a proxy server.
4. **D-004 Standalone desktop hosts**: Chose native loopback hosts with `/api/native/*` endpoints so disk persistence stays independent of browser storage and cross-origin recipe imports succeed.
5. **D-005 Diff-based backup restore**: Implemented [backupDiff.ts](../src/domain/backup/backupDiff.ts) and [fileSaveService.ts](../src/domain/export/fileSaveService.ts) so full library backups prompt for save location and show git-style diffs with explicit overwrite/delete confirmation on restore.
6. **D-006 Responsive print and PDF generation**: Paired responsive live print preview in [CookbookBuilderModal.tsx](../src/features/cookbook/CookbookBuilderModal.tsx) with a zero-dependency `%PDF-1.4` writer in [pdfGenerator.ts](../src/domain/export/pdfGenerator.ts) and Android `PrintManager` integration.
7. **D-007 Reusable meal menus**: Stored `SavedMenu` templates with relative 7-day offsets in Dexie settings so weekly menus apply cleanly across any week.
8. **D-008 Multi-format exporters**: Implemented pure TypeScript converters for schema.org JSON-LD, Markdown, and plain text to keep user libraries portable.
9. **D-009 Ingredient unit grouping**: Partitioned grouped ingredients by volume, weight, or count families and summed mixed units via exact rational arithmetic in ml and grams.
10. **D-010 Share target and file handlers**: Registered Android Share Sheet intents and `.recipe.json` content handlers in [AndroidManifest.xml](../android/app/src/main/AndroidManifest.xml).
11. **D-011 Headless HTML parser fallback**: Added a regex block-splitting fallback alongside DOM parsing so multi-recipe HTML archives parse cleanly in Node tests.
12. **D-012 On-disk storage**: Chose direct `.recipe.json` files and `library-metadata.json` storage across Desktop and Android for transparent backups and portability.

## Related Documentation

- [Project Overview](../README.md)
- [User Guide](USER_GUIDE.md)
- [File Format Specification](FILE_FORMAT.md)
- [Packaging Guide](PACKAGING.md)
- [Developer Guide](DEVELOPMENT.md)
- [Security Policy](../SECURITY.md)
