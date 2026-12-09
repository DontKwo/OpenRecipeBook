<p align="center">
  <img src="assets/logo.png" alt="OpenRecipeBook Logo" width="240" />
</p>

# OpenRecipeBook

**A free recipe manager that keeps your recipes as plain files you own.**

<p align="center">
  <a href="https://github.com/DontKwo/OpenRecipeBook/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/DontKwo/OpenRecipeBook?style=flat-square" /></a>
  <a href="https://github.com/DontKwo/OpenRecipeBook/actions/workflows/ci.yml"><img alt="Build status" src="https://img.shields.io/github/actions/workflow/status/DontKwo/OpenRecipeBook/ci.yml?branch=main&style=flat-square" /></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/github/license/DontKwo/OpenRecipeBook?style=flat-square" /></a>
  <img alt="Platforms" src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Android%20%7C%20Web-informational?style=flat-square" />
  <a href="https://github.com/DontKwo/OpenRecipeBook/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/DontKwo/OpenRecipeBook/total?style=flat-square" /></a>
</p>

<p align="center"><a href="https://dontkwo.github.io/OpenRecipeBook/"><b>Try it in your browser</b></a> · <a href="#download">Download</a> · <a href="docs/USER_GUIDE.md">User Guide</a> · <a href="docs/FAQ.md">FAQ</a></p>

<p align="center">
  <img src="assets/screenshots/01_main.png" alt="OpenRecipeBook recipe library on desktop" width="760" />
</p>

Most recipe apps charge per device or need a server. OpenRecipeBook is free on every platform and needs no account. Each recipe is a readable `.recipe.json` file in a folder you choose, so any backup or sync tool you already use works with it.

## Download

| Platform | Download | Setup Guide |
| :--- | :--- | :--- |
| Web and iPhone | [Open in Browser](https://dontkwo.github.io/OpenRecipeBook/) | Works offline once installed from the browser menu |
| Windows | [OpenRecipeBook-Windows.exe](https://github.com/DontKwo/OpenRecipeBook/releases/latest/download/OpenRecipeBook-Windows.exe) | [Windows Install Steps](docs/INSTALLATION.md#windows) |
| macOS | [OpenRecipeBook-macOS.zip](https://github.com/DontKwo/OpenRecipeBook/releases/latest/download/OpenRecipeBook-macOS.zip) | [macOS Install Steps](docs/INSTALLATION.md#macos) |
| Linux | [OpenRecipeBook-Linux.tar.gz](https://github.com/DontKwo/OpenRecipeBook/releases/latest/download/OpenRecipeBook-Linux.tar.gz) | [Linux Install Steps](docs/INSTALLATION.md#linux) |
| Android | [OpenRecipeBook-Android.apk](https://github.com/DontKwo/OpenRecipeBook/releases/latest/download/OpenRecipeBook-Android.apk) | [Android APK Install Guide](docs/APK_INSTALLATION.md) |

Desktop builds are not code signed yet, so Windows and macOS warn on first run. The setup guides show the exact steps.

## Screenshots

<p align="center">
  <img src="assets/screenshots/02_meal_planner.png" alt="OpenRecipeBook weekly meal planner" width="540" />
  <img src="assets/screenshots/03_mobile.png" alt="OpenRecipeBook on Android" width="210" />
</p>

## How to Use

1. Open the browser version or download the app for your device from the table above.
2. Add a recipe by hand, paste a web link, or [bring your library from Paprika or Recipe Keeper](docs/USER_GUIDE.md#migrating-from-paprika-and-recipe-keeper).
3. Put meals on the weekly planner and press **Add to Shopping** to get one grocery list sorted by aisle.
4. Open a recipe, pick a scale such as 2x, and cook from the step-by-step Cook Mode.

## Key Features

- Recipes are plain `.recipe.json` files in a folder you pick. Back them up or sync them with any tool.
- Scaling uses real kitchen fractions and converts between US and metric units.
- The weekly planner feeds a grocery list that adds identical ingredients together and groups them by aisle.
- Imports recipe web pages, Paprika and Recipe Keeper exports, and plain text.
- Light and dark themes, five accent colors, keyboard shortcuts, printable cookbook pages.
- No account, no ads, no tracking. The only network request is the page you ask it to import.

## How It Compares

| | OpenRecipeBook | Paprika 3 | Mealie | Tandoor |
| :--- | :--- | :--- | :--- | :--- |
| Price | Free | Paid, bought per platform | Free | Free |
| Needs a server | No | No | Yes | Yes |
| Where recipes live | Plain files in your folder | App database and vendor cloud | Server database | Server database |
| iPhone | Web app | Native app | Browser | Browser |
| Sync between devices | Your own folder sync, recipes only | Built in | Built in | Built in |
| Household accounts and API | No | No | Yes | Yes |

Compared on 2026-12-08. Planned work is listed in the [open issues](https://github.com/DontKwo/OpenRecipeBook/issues).

## Documentation

### User Documentation
- [User Guide](docs/USER_GUIDE.md)
- [Desktop Installation Guide](docs/INSTALLATION.md)
- [Android APK Installation Guide](docs/APK_INSTALLATION.md)
- [Frequently Asked Questions](docs/FAQ.md)

### Developer Documentation
- [Developer Guide](docs/DEVELOPMENT.md)
- [Developer uv Installation](docs/UV_INSTALLATION.md)
- [Packaging Guide](docs/PACKAGING.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

### AI & Technical Documentation
- [System Architecture](docs/ARCHITECTURE.md)
- [File Format Specification](docs/FILE_FORMAT.md)
- [AI Agent Reference](AGENTS.md)

### Legal & Security Policies
- [Security Policy](SECURITY.md)
- [Third-Party Notices](THIRD_PARTY_NOTICES.md)
- [MIT License](LICENSE)

## Acknowledgement

Free and open source. If you use this code in a project, or build on a modified version, a credit to [DontKwo on GitHub](https://github.com/DontKwo) is much appreciated.

## Safety & Disclaimers

- **Official `main` Releases Only**: Download executables and APKs exclusively from [DontKwo/OpenRecipeBook Releases](https://github.com/DontKwo/OpenRecipeBook/releases/latest) (`main` branch). Never run forked builds unless you are sure they contain no malware; only official `main` releases are maintained by the author, and I make no promises.
- **OS & Phone Security Warnings**: Windows SmartScreen, macOS Gatekeeper, and Android Play Protect will likely warn that independently signed apps or APK files are unrecognized or unsafe. Bypassing these warnings is strictly at your own discretion using [Desktop Installation Guide](docs/INSTALLATION.md) or [Android APK Installation Guide](docs/APK_INSTALLATION.md).
- **Local File Modifications & AS-IS Warranty**: OpenRecipeBook writes recipe and backup files into folders you select. Provided "AS IS" under the [MIT License](LICENSE) with zero warranty or liability; you use this software entirely at your own risk.
