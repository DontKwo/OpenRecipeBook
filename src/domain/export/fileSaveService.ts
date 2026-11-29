export interface SaveFileOptions {
  suggestedName: string;
  mimeType: string;
  data: Uint8Array | string;
  description?: string;
  extensions?: string[];
}

export interface SaveFileResult {
  ok: boolean;
  canceled?: boolean;
  savedPath?: string;
  method?: "native" | "file-picker" | "download";
  error?: string;
}

interface FilePickerWritable {
  write: (data: BufferSource | Blob | string) => Promise<void>;
  close: () => Promise<void>;
}

interface SaveFileHandle {
  name: string;
  createWritable: () => Promise<FilePickerWritable>;
}

interface NativeSaveBridge {
  saveExportFile?: (options: {
    defaultName: string;
    mimeType: string;
    base64Data: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }) => Promise<{ ok: boolean; canceled?: boolean; savedPath?: string; error?: string }>;
}

interface WindowWithSaveApis {
  nativeApi?: NativeSaveBridge;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<SaveFileHandle>;
}

// Convert UTF-8 string or raw bytes to binary byte buffer.
function toUint8Array(data: Uint8Array | string): Uint8Array {
  if (typeof data === "string") {
    return new TextEncoder().encode(data);
  }
  return data;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

// Prompt user for export destination using native dialog, File System Access, or browser download.
export async function saveFileWithPrompt(options: SaveFileOptions): Promise<SaveFileResult> {
  const bytes = toUint8Array(options.data);
  const win = typeof window !== "undefined" ? (window as unknown as WindowWithSaveApis) : null;
  const cleanExts = (options.extensions || []).map((ext: string): string =>
    ext.startsWith(".") ? ext.slice(1) : ext
  );

  if (win?.nativeApi?.saveExportFile) {
    try {
      const filters = cleanExts.length > 0
        ? [{ name: options.description || "Exported File", extensions: cleanExts }]
        : undefined;
      const res = await win.nativeApi.saveExportFile({
        defaultName: options.suggestedName,
        mimeType: options.mimeType,
        base64Data: uint8ArrayToBase64(bytes),
        filters
      });
      return {
        ok: Boolean(res.ok),
        canceled: Boolean(res.canceled),
        savedPath: res.savedPath,
        method: "native",
        error: res.error
      };
    } catch (err: unknown) {
      return {
        ok: false,
        method: "native",
        error: err instanceof Error ? err.message : String(err)
      };
    }
  }

  if (win && typeof win.showSaveFilePicker === "function") {
    try {
      const dotExts = (options.extensions || []).map((ext: string): string =>
        ext.startsWith(".") ? ext : `.${ext}`
      );
      const mimeBase = options.mimeType.split(";")[0].trim() || "application/octet-stream";
      const types = dotExts.length > 0
        ? [{ description: options.description || "File", accept: { [mimeBase]: dotExts } }]
        : undefined;
      const handle = await win.showSaveFilePicker({
        suggestedName: options.suggestedName,
        types
      });
      const writable = await handle.createWritable();
      const bufferCopy = new Uint8Array(bytes.byteLength);
      bufferCopy.set(bytes);
      await writable.write(bufferCopy);
      await writable.close();
      return {
        ok: true,
        savedPath: handle.name || options.suggestedName,
        method: "file-picker"
      };
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : "";
      if (errName === "AbortError") {
        return { ok: false, canceled: true, method: "file-picker" };
      }
      // Fall through to browser download when picker fails in restricted contexts.
    }
  }

  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return { ok: false, error: "File saving is unavailable in this environment" };
  }

  const downloadBytes = new Uint8Array(bytes.byteLength);
  downloadBytes.set(bytes);
  const blob = new Blob([downloadBytes], { type: options.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = options.suggestedName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Defer revocation so Android WebView and Chromium download managers finish reading the blob.
  setTimeout((): void => {
    URL.revokeObjectURL(url);
  }, 10000);

  return {
    ok: true,
    savedPath: options.suggestedName,
    method: "download"
  };
}
