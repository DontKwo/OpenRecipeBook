# Changelog

All notable changes to OpenRecipeBook are listed here. The format follows Keep a Changelog and the project uses Semantic Versioning.

## [0.2.0] - 2026-12-08

### Fixed
- Persist desktop meal plans, shopping lists, folders and settings across launches.
- Combine only identical ingredients in the shopping list instead of merging by unit alone.
- Display the actual release version in the Settings About box.
- Fold accented Latin letters in recipe file names instead of turning them into dashes.

### Security
- Restrict the desktop app's local service to its own window origin and allow only http and https imports.

### Added
- Installable offline web app (Chrome, Edge, Safari "Add to Home Screen").
- Always-visible paste box and bookmarklet for recipe sites that block importing.
- "Remove sample recipes" control in Settings.
- Release checksums and SPDX software bill of materials.

### Changed
- Enforce 44 px minimum touch targets on coarse pointers.
- Reuse the running desktop instance on a second launch.

## [0.1.20] - 2026-12-01

Last release before this changelog. See the GitHub release notes for earlier history.

## Related Documentation

- [Project Overview](README.md)
