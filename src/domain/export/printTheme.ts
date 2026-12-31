/** CSS custom properties shared by generated print documents. */
export const PRINT_THEME_CSS: string = `:root {
  --px-1: 1px;
  --px-2: 2px;
  --px-5: 5px;
  --px-6: 6px;
  --px-7: 7px;
  --px-8: 8px;
  --px-10: 10px;
  --px-13: 13px;
  --px-14: 14px;
  --px-18: 18px;
  --px-740: 740px;
  --black-a025: rgba(0, 0, 0, 0.25);
  --hex-1a1a1a: #1a1a1a;
  --hex-1c3320: #1c3320;
  --hex-263e28: #263e28;
  --hex-2e593b: #2e593b;
  --hex-333333: #333;
  --hex-444444: #444;
  --hex-555555: #555;
  --hex-666666: #666;
  --hex-777777: #777;
  --hex-7c3818: #7c3818;
  --hex-888888: #888;
  --hex-999999: #999;
  --hex-b4501f: #b4501f;
  --hex-c5cac5: #c5cac5;
  --hex-c77b16: #c77b16;
  --hex-ca6531: #ca6531;
  --hex-cccccc: #ccc;
  --hex-d5dbd5: #d5dbd5;
  --hex-d68a1f: #d68a1f;
  --hex-d7e0d7: #d7e0d7;
  --hex-dddddd: #ddd;
  --hex-dfe6df: #dfe6df;
  --hex-e4eae4: #e4eae4;
  --hex-e7cab9: #e7cab9;
  --hex-eeeeee: #eee;
  --hex-f4f7f4: #f4f7f4;
  --hex-f8faf8: #f8faf8;
  --hex-fbf5f1: #fbf5f1;
  --hex-ffffff: #ffffff;
  --white-a015: rgba(255, 255, 255, 0.15);
  --white-a025: rgba(255, 255, 255, 0.25);
}`;

export const PRINT_TOOLBAR_CSS: string = `.print-toolbar {
  position: sticky;
  top: 0;
  left: 0;
  right: 0;
  background: var(--hex-1c3320);
  color: var(--hex-ffffff);
  padding: var(--px-10) var(--px-18);
  display: flex;
  justify-content: space-between;
  align-items: center;
  z-index: 99999;
  box-shadow: 0 var(--px-2) var(--px-10) var(--black-a025);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
.print-toolbar-brand { font-size: var(--px-14); font-weight: 500; }
.print-toolbar-actions { display: flex; gap: var(--px-8); align-items: center; }
.print-toolbar .btn-print,
.print-toolbar .btn-pdf,
.print-toolbar .btn-close {
  cursor: pointer;
  font-family: inherit;
  border: var(--px-1) solid var(--white-a025);
  border-radius: var(--px-6);
  padding: var(--px-7) var(--px-14);
  font-size: var(--px-13);
  font-weight: 600;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  gap: var(--px-5);
}
.print-toolbar .btn-print { background: var(--hex-ca6531); color: var(--hex-ffffff); }
.print-toolbar .btn-pdf { background: var(--hex-2e593b); color: var(--hex-ffffff); }
.print-toolbar .btn-close { background: var(--white-a015); color: var(--hex-ffffff); }`;

export function buildPrintToolbarHtml(brandSubtitleHtml: string, savePdfTooltip: string): string {
  const savePdfBtn = `<button type="button" class="btn-pdf" data-testid="print_studio.save_pdf" onclick="window.print()" title="${savePdfTooltip}">Save as PDF</button>`; // noqa: 23
  return `<div class="print-toolbar no-print">
    <div class="print-toolbar-brand">
      <strong>OpenRecipeBook</strong> &bull; ${brandSubtitleHtml}
    </div>
    <div class="print-toolbar-actions">
      <button type="button" class="btn-print" data-testid="print_studio.print" onclick="window.print()">Print</button>
      ${savePdfBtn}
      <button type="button" class="btn-close" data-testid="print_studio.close" onclick="window.close()">Close</button>
    </div>
  </div>`;
}
