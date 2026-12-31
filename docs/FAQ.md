# Frequently Asked Questions

Answers to common questions about installing, backing up, and using OpenRecipeBook.

## Where are my recipes stored?

- **Windows Desktop**: Inside `Documents/OpenRecipeBook/recipes` by default (you can inspect or pick another folder from **Storage** or **Settings**).
- **macOS & Linux Desktop**: Inside `~/Documents/OpenRecipeBook/recipes` by default.
- **Android**: Inside the app's external `recipes` directory, viewable and exportable via **Storage** inside the app.

## Why does Windows SmartScreen, macOS Gatekeeper, or Android Play Protect warn me?

OpenRecipeBook is published independently without paid commercial code-signing certificates or app store subscriptions. Follow [Desktop Installation Guide](INSTALLATION.md) or [Android APK Installation Guide](APK_INSTALLATION.md) to review the steps, and always download exclusively from [Official Releases](https://github.com/DontKwo/OpenRecipeBook/releases/latest).

## How do I move recipes between my computer and phone?

Two options work offline:
1. Export a full `.openrecipebook.zip` backup in **Settings** and import it on your other device.
2. Copy `.recipe.json` files directly from your Desktop `recipes` folder and import them via Android **Storage** -> **Add Files**.

## Does OpenRecipeBook need an account or internet connection?

No account or cloud server is required. Everything works offline once installed. Internet access is only used when you explicitly paste a webpage URL into the recipe importer.

## Is there an iPhone or iPad app?

There is no App Store app. Open the [web version](https://dontkwo.github.io/OpenRecipeBook/) in Safari, tap Share, then Add to Home Screen. It then opens like an app and works offline. Recipes are stored on that device by the browser, so export a backup in Settings from time to time.

## Why does importing a link fail with HTTP 402 or 403?

Some large recipe sites block automated requests. Use the bookmarklet in the [User Guide](USER_GUIDE.md#save-a-recipe-from-a-site-that-blocks-importing), or copy the recipe text from the page and paste it into the import box.

## Do meal plans and shopping lists sync between devices?

Not yet. Recipe files sync when you place the recipe folder in a synced location. Meal plans, shopping lists and folders are stored per device. A full backup from Settings carries everything to another device.

## On macOS or Linux the app opens in my browser. How do I close it?

Close the browser tab, then quit OpenRecipeBook from the Dock or stop its process. Opening it again reuses the same data.

## Can I host the web version myself?

Yes. The web version is a folder of static files. Any static file host works, and each visitor's recipes stay in their own browser.

## Related Documentation

- [Project Overview](../README.md)
- [User Guide](USER_GUIDE.md)
- [Desktop Installation Guide](INSTALLATION.md)
- [Android APK Installation Guide](APK_INSTALLATION.md)
- [File Format Specification](FILE_FORMAT.md)
- [Security Policy](../SECURITY.md)
