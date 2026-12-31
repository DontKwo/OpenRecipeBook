import { afterEach, describe, expect, it } from "vitest";
import { getNativeApi } from "../src/domain/storage/storageBridge";
import { importRecipesFromUrl } from "../src/domain/import/nativeFetch";
import { saveFileWithPrompt } from "../src/domain/export/fileSaveService";

interface TauriSpyWindow {
  __TAURI_INTERNALS__?: {
    invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
  };
}

describe("Tauri v2 Native Bridge Adapter", (): void => {
  const mockGlobal = globalThis as unknown as { window?: TauriSpyWindow };
  const origWindow = mockGlobal.window;

  afterEach((): void => {
    if (origWindow === undefined) {
      delete mockGlobal.window;
    } else {
      mockGlobal.window = origWindow;
    }
  });

  it("routes storage, URL fetch, and export save through __TAURI_INTERNALS__.invoke", async (): Promise<void> => {
    const calls: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
    mockGlobal.window = {
      __TAURI_INTERNALS__: {
        invoke: async (cmd: string, args?: Record<string, unknown>): Promise<unknown> => {
          calls.push({ cmd, args });
          if (cmd === "fetch_page") {
            return {
              ok: true,
              status: 200,
              finalUrl: "https://example.org/soup",
              html: `<html><head><script type="application/ld+json">{"@type":"Recipe","name":"Tomato Bisque","recipeIngredient":["4 tomatoes","1 tbsp olive oil"]}</script></head></html>`
            };
          }
          if (cmd === "save_export_file") {
            return { ok: true, savedPath: "mock-storage/cookbook.pdf" };
          }
          return { ok: true, platform: "desktop", storagePath: "mock-storage/recipes", files: [] };
        }
      }
    };

    const api = getNativeApi();
    expect(api).not.toBeNull();
    expect(api?.isDesktop).toBe(true);

    const info = await api?.getStorageInfo?.();
    expect(info?.ok).toBe(true);
    expect(calls[0]?.cmd).toBe("get_storage_info");

    const imported = await importRecipesFromUrl("https://example.org/soup");
    expect(imported.ok).toBe(true);
    expect(imported.recipes[0]?.title).toBe("Tomato Bisque");

    const saved = await saveFileWithPrompt({
      suggestedName: "cookbook.pdf",
      mimeType: "application/pdf",
      data: new Uint8Array([37, 80, 68, 70]),
      extensions: ["pdf"]
    });
    expect(saved.ok).toBe(true);
    expect(saved.method).toBe("native");
    expect(saved.savedPath).toBe("mock-storage/cookbook.pdf");
  });
});
