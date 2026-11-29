import { describe, it, expect, afterEach } from "vitest";
import { saveFileWithPrompt, uint8ArrayToBase64 } from "../src/domain/export/fileSaveService";

describe("Cross-Platform File Save Service", (): void => {
  const globalObj = globalThis as unknown as {
    window?: Record<string, unknown>;
    document?: Record<string, unknown>;
  };

  afterEach((): void => {
    delete globalObj.window;
    delete globalObj.document;
  });

  it("encodes Uint8Array payloads to base64 accurately", (): void => {
    const raw = new TextEncoder().encode("OpenRecipeBook");
    expect(uint8ArrayToBase64(raw)).toBe("T3BlblJlY2lwZUJvb2s=");
  });

  it("routes saves through nativeApi.saveExportFile when available and propagates cancel", async (): Promise<void> => {
    let capturedName = "";
    let capturedBytesLen = 0;

    globalObj.window = {
      nativeApi: {
        saveExportFile: async (opts: { defaultName: string; base64Data: string }) => {
          capturedName = opts.defaultName;
          capturedBytesLen = Buffer.from(opts.base64Data, "base64").length;
          return { ok: true, savedPath: `/saved/${opts.defaultName}` };
        }
      }
    };

    const res = await saveFileWithPrompt({
      suggestedName: "backup.openrecipebook.zip",
      mimeType: "application/zip",
      data: new Uint8Array([1, 2, 3, 4]),
      extensions: [".zip"]
    });
    expect(res.ok).toBe(true);
    expect(res.method).toBe("native");
    expect(capturedName).toBe("backup.openrecipebook.zip");
    expect(capturedBytesLen).toBe(4);

    globalObj.window = {
      nativeApi: {
        saveExportFile: async () => ({ ok: false, canceled: true })
      }
    };
    const canceledRes = await saveFileWithPrompt({
      suggestedName: "out.json",
      mimeType: "application/json",
      data: "[]"
    });
    expect(canceledRes.ok).toBe(false);
    expect(canceledRes.canceled).toBe(true);
  });

  it("uses showSaveFilePicker when available in web browsers", async (): Promise<void> => {
    let written = new Uint8Array();
    let closed = false;

    globalObj.window = {
      showSaveFilePicker: async () => ({
        name: "picked-ingredients.json",
        createWritable: async () => ({
          write: async (data: BufferSource) => {
            written = new Uint8Array(data as ArrayBuffer);
          },
          close: async () => {
            closed = true;
          }
        })
      })
    };

    const res = await saveFileWithPrompt({
      suggestedName: "ingredients.json",
      mimeType: "application/json",
      data: '{"ok":true}',
      extensions: [".json"]
    });
    expect(res.ok).toBe(true);
    expect(res.method).toBe("file-picker");
    expect(res.savedPath).toBe("picked-ingredients.json");
    expect(closed).toBe(true);
    expect(new TextDecoder().decode(written)).toBe('{"ok":true}');
  });
});
