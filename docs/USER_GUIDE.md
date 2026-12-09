# User Guide

Learn how to organize recipes, plan meals, scale ingredients, and move your cookbook across devices with OpenRecipeBook.

## Getting Started

1. Install OpenRecipeBook using the [Desktop Installation Guide](INSTALLATION.md) (Windows, macOS, Linux) or the [Android APK Installation Guide](APK_INSTALLATION.md).
2. Open the app to browse preloaded starter recipes or add your own with **+ New Recipe**.
3. Open **Settings** or **Storage** to inspect or change where your `.recipe.json` files live on disk.

## Managing Recipes

- **Create & Edit**: Click **+ New Recipe** to enter titles, servings, prep/cook times, categorized ingredient groups, step-by-step directions, photos, tags, and ratings.
- **Scale Servings**: Use quick multipliers (`0.5x`, `1x`, `2x`, `3x`) or custom yields. Ingredient quantities update automatically with clean kitchen fractions.
- **Interactive Cook Mode**: Open any recipe and launch **Cook Mode** for large typography, screen wake-lock support, checked ingredients, and concurrent countdown timers.

## Importing & Exporting Recipes

- **Web URLs**: Paste any recipe webpage URL into the importer to extract structured recipe data automatically. If a site requires a subscription or blocks automated requests, paste copied recipe text directly into the fallback box. On Android, use your browser's **Share** menu and pick **OpenRecipeBook**.
- **Archives & Text**: Import `.recipe.json`, `.openrecipebook.zip` backups, Recipe Keeper zip archives, `.paprikarecipes` exports, JSON-LD files, or plain text.
- **Full Library Backups**: Export a `.openrecipebook.zip` archive from **Settings**, and review added/modified/unchanged differences before restoring with explicit overwrite confirmation.

## Migrating from Paprika and Recipe Keeper

1. **From Paprika (Desktop or Mobile)**:
   - In Paprika, open **File** -> **Export** (or **Settings** -> **Export Recipes**) and choose **Paprika Recipe Format (`.paprikarecipes`)**.
   - In OpenRecipeBook, open **Settings** -> **Data Backup & Import** -> click **Import Paprika / Recipe Keeper / File** (or drag the `.paprikarecipes` file anywhere onto the window) and confirm your imported recipes.
2. **From Recipe Keeper (Desktop or Mobile)**:
   - In Recipe Keeper, open **Export** -> select **HTML (`.zip`)** so all recipe photos and text are exported together.
   - In OpenRecipeBook, open **Settings** -> **Data Backup & Import** -> click **Import Paprika / Recipe Keeper / File**, pick your Recipe Keeper `.zip`, and review the imported recipes and attached photos.

## Syncing Across Devices

- Open **Settings** -> **Recipe Save Location** -> click **Change Save Location** to choose where `.recipe.json` files live, transfer files from the old location in one click, or click **Sync Across Devices** for Syncthing and `.openrecipebook.zip` workflows.

## Meal Planner, Ingredient Totals & Shopping List

- **Meal Planner**: Switch between Week and Month views, drag recipes from the Recipe Tray into Breakfast, Lunch, Dinner, or Snack slots, or generate a plan automatically.
- **Ingredient Totals**: Select multiple recipes to combine shared ingredients (such as summing `1 cup` + `8 tbsp` flour into `1 1/2 cups` flour) before batch cooking or shopping.
- **Shopping List**: Send planned meals or selected recipes straight to your Shopping List, sorted by grocery aisle with interactive checkboxes and clipboard export.

## Save a recipe from a site that blocks importing

Some large recipe sites refuse automated requests, so **Import Link** reports an HTTP 402 or 403 error. Your own browser can still read the page. This bookmarklet copies the page's recipe data so you can paste it into OpenRecipeBook.

1. Create a new bookmark in your browser and name it `Copy recipe`.
2. Paste this as the bookmark's address:

```text
javascript:(()=>{const b=[...document.querySelectorAll('script[type="application/ld+json"]')].map(s=>s.textContent).filter(t=>/"@type"\s*:\s*(\[[^\]]*)?"Recipe"/.test(t));if(!b.length){alert('No recipe data found on this page.');return;}navigator.clipboard.writeText(b.map(t=>'<script type="application/ld+json">'+t+'<\/script>').join('\n')).then(()=>alert('Recipe copied. In OpenRecipeBook: New Recipe, Import Link, paste into the box, Parse Pasted Recipe.'),()=>alert('Copy was blocked. Click the page once and try again.'));})();
```

3. Open the recipe page and click the bookmark.
4. In OpenRecipeBook choose **New Recipe**, then **Import Link**, paste into the box and press **Parse Pasted Recipe**.

The bookmarklet runs only when you click it and sends nothing anywhere.

## Related Documentation

- [Project Overview](../README.md)
- [Desktop Installation Guide](INSTALLATION.md)
- [Android APK Installation Guide](APK_INSTALLATION.md)
- [Frequently Asked Questions](FAQ.md)
- [File Format Specification](FILE_FORMAT.md)
- [Developer Guide](DEVELOPMENT.md)
- [Security Policy](../SECURITY.md)
