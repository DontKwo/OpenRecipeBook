# AI Agent Operational Reference

Operational context and invariants for agents working in `OpenRecipeBook`.

## Architecture

| Component | Purpose | Location |
|:---|:---|:---|
| Frontend Stack | Vite, React 18, TypeScript, CSS Modules, and Dexie.js IndexedDB cache | [theme.css](src/styles/theme.css), [db.ts](src/data/db.ts) |
| Branding Isolation | Centralized user-facing app names, package IDs, and repository links | [brand.ts](src/config/brand.ts) |
| On-Disk Recipe Storage | Persists `.recipe.json` files and `library-metadata.json` in the recipe directory | [recipeStorageService.ts](src/domain/storage/recipeStorageService.ts) |
| Desktop Packaging | Packages `dist/` into Windows `.exe`, macOS `.app` zip, and Linux `.tar.gz` hosts | [build_desktop_exe.cjs](scripts/build_desktop_exe.cjs), [build_desktop_unix.cjs](scripts/build_desktop_unix.cjs) |
| Android Wrapper | Native Gradle app using `WebViewAssetLoader` and `JavascriptInterface` | [MainActivity.java](android/app/src/main/java/org/openrecipebook/app/MainActivity.java) |

## Verification Commands

- Unit tests: `npm test` (Vitest suite in `tests/`)
- Production bundle: `npm run build`
- Desktop executables & self-tests:
  - Windows: `npm run build:desktop` then `.\build\OpenRecipeBook-Windows.exe --self-test` and `node scripts/verify_desktop_exe.cjs`
  - macOS/Linux: `node scripts/build_desktop_unix.cjs --self-test`
- Strict lint & link check:
  - `claudemd_linter.py . --level strict --full`
  - `link_checker.py .`

## Coding & Documentation Rules

- Keep all TypeScript functions explicitly typed with parameter and return annotations.
- Never place unlinked backticked `.md` paths in Markdown prose; link directly using relative Markdown paths.
- Keep `README.md` user-focused (`<= 120` lines), free of checksums, CI details, or build/test commands, and maintain `## Related Documentation` footers on every file under [docs/](docs/USER_GUIDE.md).
- Avoid hardcoded drive letters, user home paths, personal names, placeholder tokens, and AI writing cliches.
