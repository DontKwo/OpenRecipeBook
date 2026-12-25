package org.openrecipebook.app;

import android.annotation.SuppressLint;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.util.Log;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.webkit.WebViewAssetLoader;
import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends AppCompatActivity {
    private static final String TAG = "OpenRecipeBook";
    private static final String APP_ORIGIN = "https://appassets.androidplatform.net"; // noqa: 26
    private static final String PREFS_NAME = "orb_storage_prefs";
    private static final String KEY_ACTIVE_TREE = "active_tree_uri";
    private static final String KEY_PREV_TYPE = "prev_location_type";
    private static final String KEY_PREV_TREE = "prev_tree_uri";
    private static final String KEY_LOCATION_HISTORY = "location_history_json";

    private WebView webView;
    private WebView printWebView;
    private WebViewAssetLoader assetLoader;
    private ValueCallback<Uri[]> filePathCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;
    private ActivityResultLauncher<Intent> folderPickerLauncher;
    private ActivityResultLauncher<Intent> saveFileLauncher;

    @Nullable
    private String pendingFolderReqId;
    @Nullable
    private String pendingSaveReqId;
    @Nullable
    private byte[] pendingSaveBytes;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);

        fileChooserLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (filePathCallback != null) {
                    Uri[] results = null;
                    if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                        Intent data = result.getData();
                        if (data.getClipData() != null) {
                            int count = data.getClipData().getItemCount();
                            results = new Uri[count];
                            for (int i = 0; i < count; i++) {
                                results[i] = data.getClipData().getItemAt(i).getUri();
                            }
                        } else if (data.getData() != null) {
                            results = new Uri[] { data.getData() };
                        }
                    }
                    filePathCallback.onReceiveValue(results);
                    filePathCallback = null;
                }
            }
        );

        folderPickerLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                String reqId = pendingFolderReqId;
                pendingFolderReqId = null;
                if (reqId == null) return;

                if (result.getResultCode() != RESULT_OK || result.getData() == null || result.getData().getData() == null) {
                    resolveNativeJson(reqId, buildCanceledJson());
                    return;
                }
                Uri treeUri = result.getData().getData();
                try {
                    int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                    getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
                } catch (Exception ignored) {
                    // Some providers omit persistable flag support
                }

                NativeBridge helper = new NativeBridge(this);
                JSONObject response = helper.applyChosenTreeUri(treeUri.toString());
                resolveNativeJson(reqId, response);
            }
        );

        saveFileLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                String reqId = pendingSaveReqId;
                byte[] bytes = pendingSaveBytes;
                pendingSaveReqId = null;
                pendingSaveBytes = null;
                if (reqId == null) return;

                if (result.getResultCode() != RESULT_OK || result.getData() == null || result.getData().getData() == null) {
                    resolveNativeJson(reqId, buildCanceledJson());
                    return;
                }
                Uri targetUri = result.getData().getData();
                if (bytes == null) {
                    bytes = new byte[0];
                }
                try (OutputStream os = getContentResolver().openOutputStream(targetUri, "wt")) {
                    if (os == null) {
                        resolveNativeJson(reqId, buildErrorJson("Unable to open chosen save location"));
                        return;
                    }
                    os.write(bytes);
                    os.flush();
                    JSONObject ok = new JSONObject();
                    ok.put("ok", true);
                    ok.put("savedPath", targetUri.toString());
                    resolveNativeJson(reqId, ok);
                } catch (Exception e) {
                    resolveNativeJson(reqId, buildErrorJson(e.getMessage() != null ? e.getMessage() : "Save failed"));
                }
            }
        );

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        assetLoader = new WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();

        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString();
                if (url.startsWith(APP_ORIGIN + "/")) {
                    return false;
                }
                String scheme = uri.getScheme();
                if ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) {
                    try {
                        Intent browserIntent = new Intent(Intent.ACTION_VIEW, uri);
                        startActivity(browserIntent);
                    } catch (Exception ignored) {
                        // Ignore when no browser handler is installed
                    }
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && url.startsWith(APP_ORIGIN)) {
                    injectNativeBridge(view);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                WebView webView,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                intent.setType("*/*");
                if (fileChooserParams != null && fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                try {
                    fileChooserLauncher.launch(intent);
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        webView.addJavascriptInterface(new NativeBridge(this), "AndroidBridge");

        String targetUrl = APP_ORIGIN + "/index.html";
        String sharedUrl = extractSharedUrl(getIntent());
        if (sharedUrl != null && !sharedUrl.isEmpty()) {
            try {
                targetUrl += "#import-url=" + URLEncoder.encode(sharedUrl, "UTF-8");
            } catch (Exception ignored) {
                targetUrl += "#import-url=" + sharedUrl;
            }
        }

        webView.loadUrl(targetUrl);
    }

    private void resolveNativeJson(@NonNull String reqId, @NonNull JSONObject payload) {
        runOnUiThread(() -> {
            if (webView != null) {
                String script = "window.__orbResolveNative && window.__orbResolveNative(" +
                    JSONObject.quote(reqId) + ", " + payload.toString() + ");";
                webView.evaluateJavascript(script, null);
            }
        });
    }

    private static JSONObject buildCanceledJson() {
        JSONObject res = new JSONObject();
        try {
            res.put("ok", false);
            res.put("canceled", true);
        } catch (Exception e) {
            Log.w(TAG, "Failed to build canceled JSON", e);
        }
        return res;
    }

    private static JSONObject buildErrorJson(String message) {
        JSONObject res = new JSONObject();
        try {
            res.put("ok", false);
            res.put("error", message != null ? message : "Operation failed");
        } catch (Exception e) {
            Log.w(TAG, "Failed to build error JSON", e);
        }
        return res;
    }

    public void launchFolderPicker(@NonNull String reqId) {
        runOnUiThread(() -> {
            if (pendingFolderReqId != null) {
                resolveNativeJson(pendingFolderReqId, buildCanceledJson());
            }
            pendingFolderReqId = reqId;
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                intent.addFlags(
                    Intent.FLAG_GRANT_READ_URI_PERMISSION |
                    Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION |
                    Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
                );
                folderPickerLauncher.launch(intent);
            } catch (Exception e) {
                pendingFolderReqId = null;
                resolveNativeJson(reqId, buildErrorJson(e.getMessage()));
            }
        });
    }

    public void launchSaveFileDialog(@NonNull String reqId, String defaultName, String mimeType, String base64Data) {
        runOnUiThread(() -> {
            if (pendingSaveReqId != null) {
                resolveNativeJson(pendingSaveReqId, buildCanceledJson());
            }
            try {
                pendingSaveBytes = Base64.decode(base64Data != null ? base64Data : "", Base64.DEFAULT);
            } catch (Exception e) {
                resolveNativeJson(reqId, buildErrorJson("Invalid export payload"));
                return;
            }
            pendingSaveReqId = reqId;
            try {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType((mimeType != null && !mimeType.isEmpty()) ? mimeType : "application/octet-stream");
                intent.putExtra(Intent.EXTRA_TITLE, (defaultName != null && !defaultName.isEmpty()) ? defaultName : "export.dat");
                saveFileLauncher.launch(intent);
            } catch (Exception e) {
                pendingSaveReqId = null;
                pendingSaveBytes = null;
                resolveNativeJson(reqId, buildErrorJson(e.getMessage()));
            }
        });
    }

    private static String stripBlockedElement(@NonNull String html, @NonNull String tagName) {
        String lower = html.toLowerCase(Locale.ROOT);
        String openToken = "<" + tagName;
        String closeToken = "</" + tagName + ">";
        StringBuilder sb = new StringBuilder(html.length());
        int pos = 0;
        while (pos < html.length()) {
            int start = lower.indexOf(openToken, pos);
            if (start < 0) {
                sb.append(html, pos, html.length());
                break;
            }
            int nextCharIdx = start + openToken.length();
            if (nextCharIdx < lower.length()) {
                char nc = lower.charAt(nextCharIdx);
                if (Character.isLetterOrDigit(nc) || nc == '_' || nc == '-') {
                    sb.append(html, pos, nextCharIdx);
                    pos = nextCharIdx;
                    continue;
                }
            }
            sb.append(html, pos, start);
            int openEnd = lower.indexOf('>', nextCharIdx);
            if (openEnd < 0) {
                break;
            }
            if (openEnd > start && lower.charAt(openEnd - 1) == '/') {
                pos = openEnd + 1;
                continue;
            }
            int close = lower.indexOf(closeToken, openEnd + 1);
            if (close < 0) {
                pos = openEnd + 1;
            } else {
                pos = close + closeToken.length();
            }
        }
        return sb.toString();
    }

    private static String sanitizePrintHtml(@Nullable String html) {
        if (html == null) {
            return "";
        }
        String cleaned = stripBlockedElement(html, "script");
        cleaned = stripBlockedElement(cleaned, "iframe");
        cleaned = stripBlockedElement(cleaned, "object");
        cleaned = cleaned.replace("javascript:", "blocked:").replace("JAVASCRIPT:", "blocked:");
        return cleaned;
    }

    public void launchPrintHtml(@NonNull String reqId, String title, String html) {
        runOnUiThread(() -> {
            try {
                if (printWebView != null) {
                    printWebView.destroy();
                }
                printWebView = new WebView(MainActivity.this);
                WebSettings pSettings = printWebView.getSettings();
                pSettings.setJavaScriptEnabled(false);
                pSettings.setAllowFileAccess(false);
                pSettings.setAllowContentAccess(false);
                final String jobName = (title != null && !title.trim().isEmpty()) ? title.trim() : "OpenRecipeBook Print";
                final byte[] docBytes = sanitizePrintHtml(html).getBytes(StandardCharsets.UTF_8);
                final String localPrintUrl = APP_ORIGIN + "#__print_doc__";
                printWebView.setWebViewClient(new WebViewClient() {
                    @Nullable
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                        if (request != null && request.getUrl() != null && localPrintUrl.equals(request.getUrl().toString())) {
                            return new WebResourceResponse("text/html", "UTF-8", new ByteArrayInputStream(docBytes));
                        }
                        return null;
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                        if (printManager == null) {
                            resolveNativeJson(reqId, buildErrorJson("Android Print service unavailable"));
                            return;
                        }
                        PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(jobName);
                        printManager.print(jobName, adapter, new PrintAttributes.Builder().build());
                        JSONObject ok = new JSONObject();
                        try {
                            ok.put("ok", true);
                        } catch (Exception e) {
                            Log.w(TAG, "Failed to build print ok JSON", e);
                        }
                        resolveNativeJson(reqId, ok);
                    }
                });
                printWebView.loadUrl(localPrintUrl);
            } catch (Exception e) {
                resolveNativeJson(reqId, buildErrorJson(e.getMessage() != null ? e.getMessage() : "Print failed"));
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String sharedUrl = extractSharedUrl(intent);
        if (sharedUrl != null && !sharedUrl.isEmpty() && webView != null) {
            try {
                String hashUrl = APP_ORIGIN + "/index.html#import-url=" + URLEncoder.encode(sharedUrl, "UTF-8");
                webView.loadUrl(hashUrl);
            } catch (Exception ignored) {
                webView.loadUrl(APP_ORIGIN + "/index.html#import-url=" + sharedUrl);
            }
        }
    }

    private String extractSharedUrl(@Nullable Intent intent) {
        if (intent == null) return null;
        String action = intent.getAction();
        String type = intent.getType();
        if (Intent.ACTION_SEND.equals(action) && type != null && "text/plain".equals(type)) {
            String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (sharedText != null) {
                int httpIdx = sharedText.indexOf("http://"); // noqa: 26
                int httpsIdx = sharedText.indexOf("https://"); // noqa: 26
                int startIdx = httpsIdx >= 0 ? httpsIdx : httpIdx;
                if (startIdx >= 0) {
                    int endIdx = sharedText.indexOf(" ", startIdx);
                    return endIdx > startIdx ? sharedText.substring(startIdx, endIdx) : sharedText.substring(startIdx);
                }
                return sharedText.trim();
            }
        }
        return null;
    }

    private void injectNativeBridge(@NonNull WebView view) {
        String js = "(function() {" +
            "  if (window.nativeApi && window.nativeApi.isAndroid) return;" +
            "  window.__orbNativePending = window.__orbNativePending || {};" +
            "  window.__orbResolveNative = function(reqId, payload) {" +
            "    var entry = window.__orbNativePending[reqId];" +
            "    if (entry) {" +
            "      delete window.__orbNativePending[reqId];" +
            "      entry.resolve(payload);" +
            "    }" +
            "  };" +
            "  function callBridge(fnName, args) {" +
            "    if (window.AndroidBridge && typeof window.AndroidBridge[fnName] === 'function') {" +
            "      try {" +
            "        var raw = window.AndroidBridge[fnName].apply(window.AndroidBridge, args || []);" +
            "        return Promise.resolve(JSON.parse(raw));" +
            "      } catch (e) {" +
            "        return Promise.resolve({ ok: false, error: String(e) });" +
            "      }" +
            "    }" +
            "    return Promise.resolve({ ok: false, error: 'AndroidBridge unavailable' });" +
            "  }" +
            "  function callBridgeAsync(fnName, args) {" +
            "    return new Promise(function(resolve) {" +
            "      if (!(window.AndroidBridge && typeof window.AndroidBridge[fnName] === 'function')) {" +
            "        resolve({ ok: false, error: 'AndroidBridge unavailable' });" +
            "        return;" +
            "      }" +
            "      var reqId = 'orb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);" +
            "      window.__orbNativePending[reqId] = { resolve: resolve };" +
            "      try {" +
            "        window.AndroidBridge[fnName].apply(window.AndroidBridge, [reqId].concat(args || []));" +
            "      } catch (e) {" +
            "        delete window.__orbNativePending[reqId];" +
            "        resolve({ ok: false, error: String(e) });" +
            "      }" +
            "    });" +
            "  }" +
            "  window.nativeApi = {" +
            "    isAndroid: true," +
            "    isDesktop: false," +
            "    isElectron: false," +
            "    fetchPage: function(url) { return callBridge('fetchUrl', [url]); }," +
            "    fetchImage: function(url) { return callBridgeAsync('fetchImageAsync', [url]); }," +
            "    getStorageInfo: function() { return callBridge('getStorageInfo', []); }," +
            "    openStorageFolder: function() { return callBridge('openStorageFolder', []); }," +
            "    getLocationHistory: function() { return callBridge('getLocationHistory', []); }," +
            "    chooseStorageFolder: function() { return callBridgeAsync('chooseStorageFolderAsync', []); }," +
            "    transferStorageFiles: function(opts) { return callBridge('transferStorageFiles', [Boolean(opts && opts.removeSource)]); }," +
            "    writeStorageFile: function(name, content) { return callBridge('writeStorageFile', [name, content]); }," +
            "    writeStorageFileBase64: function(name, b64) { return callBridge('writeStorageFileBase64', [name, b64]); }," +
            "    readStorageFile: function(name) { return callBridge('readStorageFile', [name]); }," +
            "    deleteStorageFile: function(name) { return callBridge('deleteStorageFile', [name]); }," +
            "    saveExportFile: function(opts) { return callBridgeAsync('saveExportFileAsync', [opts && opts.defaultName || 'export.dat', opts && opts.mimeType || 'application/octet-stream', opts && opts.base64Data || '']); }," +
            "    printHtmlDocument: function(opts) { return callBridgeAsync('printHtmlAsync', [opts && opts.title || 'OpenRecipeBook', opts && opts.html || '']); }" +
            "  };" +
            "})();";
        view.evaluateJavascript(js, null);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    public static File resolveDefaultRecipesDir(@NonNull Context ctx) {
        File base = ctx.getExternalFilesDir("recipes");
        if (base == null) {
            base = new File(ctx.getFilesDir(), "recipes");
        }
        if (!base.exists()) {
            base.mkdirs();
        }
        return base;
    }

    public static class NativeBridge {
        private final Context context;

        public NativeBridge(Context context) {
            this.context = context;
        }

        private SharedPreferences prefs() {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        }

        @Nullable
        private Uri getActiveTreeUri() {
            String raw = prefs().getString(KEY_ACTIVE_TREE, null);
            if (raw == null || raw.trim().isEmpty()) return null;
            return Uri.parse(raw);
        }

        private File getDefaultRecipesDir() {
            return resolveDefaultRecipesDir(context);
        }

        private static String describeTreeUri(@NonNull Uri treeUri) {
            try {
                String docId = DocumentsContract.getTreeDocumentId(treeUri);
                if (docId != null && !docId.isEmpty()) {
                    return docId;
                }
            } catch (Exception e) {
                Log.w(TAG, "Unable to read SAF tree document ID", e);
            }
            return treeUri.toString();
        }

        private static String sanitizeFilename(String rawName) {
            if (rawName == null) return "";
            String cleaned = rawName.replace('/', '_').replace('\\', '_').replace("..", "").trim();
            if (cleaned.isEmpty() || ".".equals(cleaned)) {
                return "";
            }
            return cleaned;
        }

        private static String classifyFile(String filename) {
            String lower = filename.toLowerCase(Locale.US);
            if ("library-metadata.json".equals(lower)) return "metadata";
            if (lower.endsWith(".recipe.json") || lower.endsWith(".json") || lower.endsWith(".jsonld")) return "recipe";
            if (lower.endsWith(".zip") || lower.endsWith(".paprikarecipes")) return "archive";
            if (lower.endsWith(".txt") || lower.endsWith(".md")) return "text";
            return "other";
        }

        private static String formatIsoUtc(long epochMillis) {
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
            return sdf.format(new Date(epochMillis));
        }

        private static byte[] readAllBytes(InputStream is) throws Exception {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int len;
            while ((len = is.read(buf)) != -1) {
                out.write(buf, 0, len);
            }
            return out.toByteArray();
        }

        private static String readAllUtf8(File file) throws Exception {
            try (FileInputStream fis = new FileInputStream(file)) {
                return new String(readAllBytes(fis), StandardCharsets.UTF_8);
            }
        }

        private static String buildErrorResponse(String message) {
            try {
                JSONObject err = new JSONObject();
                err.put("ok", false);
                err.put("error", message);
                return err.toString();
            } catch (Exception ignored) {
                return "{\"ok\":false,\"error\":\"Operation failed\"}";
            }
        }

        private static class SafFileMeta {
            final String name;
            final Uri uri;
            final long sizeBytes;
            final long lastModified;

            SafFileMeta(String name, Uri uri, long sizeBytes, long lastModified) {
                this.name = name;
                this.uri = uri;
                this.sizeBytes = sizeBytes;
                this.lastModified = lastModified;
            }
        }

        private List<SafFileMeta> listSafFiles(@NonNull Uri treeUri) {
            List<SafFileMeta> items = new ArrayList<>();
            ContentResolver cr = context.getContentResolver();
            Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(
                treeUri,
                DocumentsContract.getTreeDocumentId(treeUri)
            );
            String[] projection = new String[] {
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
                DocumentsContract.Document.COLUMN_SIZE,
                DocumentsContract.Document.COLUMN_LAST_MODIFIED
            };
            try (Cursor cursor = cr.query(childrenUri, projection, null, null, null)) {
                if (cursor == null) return items;
                while (cursor.moveToNext()) {
                    String docId = cursor.getString(0);
                    String name = cursor.getString(1);
                    String mime = cursor.getString(2);
                    long size = cursor.isNull(3) ? 0L : cursor.getLong(3);
                    long mod = cursor.isNull(4) ? System.currentTimeMillis() : cursor.getLong(4);
                    if (name == null || DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                        continue;
                    }
                    Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                    items.add(new SafFileMeta(name, docUri, size, mod));
                }
            } catch (Exception ignored) {
                // Unreadable or revoked SAF permission
            }
            return items;
        }

        @Nullable
        private Uri findSafFile(@NonNull Uri treeUri, @NonNull String filename) {
            for (SafFileMeta item : listSafFiles(treeUri)) {
                if (filename.equals(item.name)) {
                    return item.uri;
                }
            }
            return null;
        }

        private File resolveSafeDefaultFile(String rawFilename) throws Exception {
            String safe = sanitizeFilename(rawFilename);
            if (safe.isEmpty()) {
                throw new IllegalArgumentException("Invalid filename");
            }
            File rootDir = getDefaultRecipesDir().getCanonicalFile();
            File candidate = new File(rootDir, safe).getCanonicalFile();
            if (!candidate.toPath().normalize().startsWith(rootDir.toPath().normalize())) {
                throw new SecurityException("Path escapes recipe storage directory");
            }
            return candidate;
        }

        private String writeBytesToActive(@NonNull String safeName, @NonNull byte[] bytes) throws Exception {
            Uri treeUri = getActiveTreeUri();
            if (treeUri != null) {
                ContentResolver cr = context.getContentResolver();
                Uri existing = findSafFile(treeUri, safeName);
                Uri targetUri = existing;
                if (targetUri == null) {
                    Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(
                        treeUri,
                        DocumentsContract.getTreeDocumentId(treeUri)
                    );
                    targetUri = DocumentsContract.createDocument(cr, parentDocUri, "application/octet-stream", safeName);
                }
                if (targetUri == null) {
                    throw new IllegalStateException("Could not create document in chosen folder");
                }
                try (OutputStream os = cr.openOutputStream(targetUri, "wt")) {
                    if (os == null) {
                        throw new IllegalStateException("Unable to open document output stream");
                    }
                    os.write(bytes);
                    os.flush();
                }
                return targetUri.toString();
            }
            File target = resolveSafeDefaultFile(safeName);
            try (FileOutputStream fos = new FileOutputStream(target, false)) {
                fos.write(bytes);
                fos.flush();
            }
            return target.getAbsolutePath();
        }

        private int countFilesInLocation(@Nullable String locationType, @Nullable String treeStr) {
            if ("default".equals(locationType)) {
                File[] list = getDefaultRecipesDir().listFiles();
                int count = 0;
                if (list != null) {
                    for (File f : list) {
                        if (f.isFile()) count++;
                    }
                }
                return count;
            }
            if ("tree".equals(locationType) && treeStr != null && !treeStr.isEmpty()) {
                return listSafFiles(Uri.parse(treeStr)).size();
            }
            return 0;
        }

        private void recordLocationHistory(@NonNull String path) {
            try {
                SharedPreferences p = prefs();
                String raw = p.getString(KEY_LOCATION_HISTORY, "[]");
                JSONArray arr = new JSONArray(raw);
                JSONArray updated = new JSONArray();
                JSONObject current = new JSONObject();
                current.put("path", path);
                current.put("lastUsedAt", formatIsoUtc(System.currentTimeMillis()));
                updated.put(current);
                for (int i = 0; i < arr.length() && updated.length() < 20; i++) {
                    JSONObject item = arr.getJSONObject(i);
                    if (!path.equals(item.optString("path", ""))) {
                        updated.put(item);
                    }
                }
                p.edit().putString(KEY_LOCATION_HISTORY, updated.toString()).apply();
            } catch (Exception e) {
                Log.w(TAG, "Unable to record storage location history", e);
            }
        }

        @JavascriptInterface
        public String getLocationHistory() {
            SharedPreferences p = prefs();
            return p.getString(KEY_LOCATION_HISTORY, "[]");
        }

        public JSONObject applyChosenTreeUri(@NonNull String nextTreeStr) {
            SharedPreferences p = prefs();
            String oldTree = p.getString(KEY_ACTIVE_TREE, null);
            String currentDisplay = oldTree != null ? describeTreeUri(Uri.parse(oldTree)) : getDefaultRecipesDir().getAbsolutePath();
            String nextDisplay = describeTreeUri(Uri.parse(nextTreeStr));

            if (oldTree == null || !oldTree.equals(nextTreeStr)) {
                String prevType = (oldTree != null && !oldTree.isEmpty()) ? "tree" : "default";
                p.edit()
                    .putString(KEY_PREV_TYPE, prevType)
                    .putString(KEY_PREV_TREE, oldTree != null ? oldTree : "")
                    .putString(KEY_ACTIVE_TREE, nextTreeStr)
                    .apply();
                recordLocationHistory(currentDisplay);
                recordLocationHistory(nextDisplay);
            }

            JSONObject res = new JSONObject();
            try {
                res.put("ok", true);
                res.put("storagePath", nextDisplay);
                String prevType = p.getString(KEY_PREV_TYPE, "none");
                String prevTree = p.getString(KEY_PREV_TREE, "");
                if (!"none".equals(prevType) && !currentDisplay.equals(nextDisplay)) {
                    res.put("previousStoragePath", currentDisplay);
                    res.put("previousFileCount", countFilesInLocation(prevType, prevTree));
                }
            } catch (Exception e) {
                Log.w(TAG, "Unable to build chosen URI response", e);
            }
            return res;
        }

        @JavascriptInterface
        public void chooseStorageFolderAsync(String reqId) {
            if (context instanceof MainActivity) {
                ((MainActivity) context).launchFolderPicker(reqId);
            }
        }

        @JavascriptInterface
        public void saveExportFileAsync(String reqId, String defaultName, String mimeType, String base64Data) {
            if (context instanceof MainActivity) {
                ((MainActivity) context).launchSaveFileDialog(reqId, defaultName, mimeType, base64Data);
            }
        }

        @JavascriptInterface
        public void printHtmlAsync(String reqId, String title, String html) {
            if (context instanceof MainActivity) {
                ((MainActivity) context).launchPrintHtml(reqId, title, html);
            }
        }

        @JavascriptInterface
        public String transferStorageFiles(boolean removeSource) {
            try {
                SharedPreferences p = prefs();
                String prevType = p.getString(KEY_PREV_TYPE, "none");
                String prevTree = p.getString(KEY_PREV_TREE, "");
                Uri activeTree = getActiveTreeUri();
                String toDisplay = activeTree != null ? describeTreeUri(activeTree) : getDefaultRecipesDir().getAbsolutePath();

                if ("none".equals(prevType)) {
                    JSONObject res = new JSONObject();
                    res.put("ok", true);
                    res.put("transferredCount", 0);
                    res.put("skippedCount", 0);
                    res.put("toPath", toDisplay);
                    return res.toString();
                }

                int transferred = 0;
                int skipped = 0;
                String fromDisplay = "default".equals(prevType)
                    ? getDefaultRecipesDir().getAbsolutePath()
                    : describeTreeUri(Uri.parse(prevTree));

                if (fromDisplay.equals(toDisplay)) {
                    p.edit().putString(KEY_PREV_TYPE, "none").remove(KEY_PREV_TREE).apply();
                    JSONObject res = new JSONObject();
                    res.put("ok", true);
                    res.put("transferredCount", 0);
                    res.put("skippedCount", 0);
                    res.put("fromPath", fromDisplay);
                    res.put("toPath", toDisplay);
                    return res.toString();
                }

                if ("default".equals(prevType)) {
                    File[] list = getDefaultRecipesDir().listFiles();
                    if (list != null) {
                        for (File f : list) {
                            if (!f.isFile()) continue;
                            byte[] bytes;
                            try (FileInputStream fis = new FileInputStream(f)) {
                                bytes = readAllBytes(fis);
                            }
                            writeBytesToActive(f.getName(), bytes);
                            transferred++;
                            if (removeSource) {
                                f.delete();
                            }
                        }
                    }
                } else if ("tree".equals(prevType) && prevTree != null && !prevTree.isEmpty()) {
                    ContentResolver cr = context.getContentResolver();
                    for (SafFileMeta item : listSafFiles(Uri.parse(prevTree))) {
                        String safe = sanitizeFilename(item.name);
                        if (safe.isEmpty()) {
                            skipped++;
                            continue;
                        }
                        byte[] bytes;
                        try (InputStream is = cr.openInputStream(item.uri)) {
                            if (is == null) {
                                skipped++;
                                continue;
                            }
                            bytes = readAllBytes(is);
                        }
                        writeBytesToActive(safe, bytes);
                        transferred++;
                        if (removeSource) {
                            try {
                                DocumentsContract.deleteDocument(cr, item.uri);
                            } catch (Exception e) {
                                Log.w(TAG, "Unable to delete source SAF document", e);
                            }
                        }
                    }
                }

                p.edit().putString(KEY_PREV_TYPE, "none").remove(KEY_PREV_TREE).apply();

                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("transferredCount", transferred);
                res.put("skippedCount", skipped);
                res.put("fromPath", fromDisplay);
                res.put("toPath", toDisplay);
                return res.toString();
            } catch (Exception e) {
                return buildErrorResponse(e.getMessage() != null ? e.getMessage() : "Transfer failed");
            }
        }

        private void populateRecipeJsonMeta(JSONObject item, String kind, String text) {
            if (!"recipe".equals(kind)) return;
            try {
                JSONObject parsed = new JSONObject(text);
                if ("openrecipebook-recipe".equals(parsed.optString("format")) && parsed.has("recipe")) {
                    JSONObject rec = parsed.getJSONObject("recipe");
                    item.put("recipeId", rec.optString("id", ""));
                    item.put("recipeTitle", rec.optString("title", ""));
                } else if (parsed.has("title")) {
                    item.put("recipeId", parsed.optString("id", ""));
                    item.put("recipeTitle", parsed.optString("title", ""));
                }
            } catch (Exception ignored) {
                // Ignore non-recipe JSON metadata
            }
        }

        @JavascriptInterface
        public String getStorageInfo() {
            try {
                Uri activeTree = getActiveTreeUri();
                JSONArray filesArray = new JSONArray();
                String storagePath;

                if (activeTree != null) {
                    storagePath = describeTreeUri(activeTree);
                    ContentResolver cr = context.getContentResolver();
                    List<SafFileMeta> safItems = listSafFiles(activeTree);
                    safItems.sort((a, b) -> Long.compare(b.lastModified, a.lastModified));
                    for (SafFileMeta f : safItems) {
                        String kind = classifyFile(f.name);
                        JSONObject item = new JSONObject();
                        item.put("name", f.name);
                        item.put("path", f.uri.toString());
                        item.put("sizeBytes", f.sizeBytes);
                        item.put("updatedAt", formatIsoUtc(f.lastModified));
                        item.put("kind", kind);
                        if ("recipe".equals(kind) && f.sizeBytes < 1024 * 1024) {
                            try (InputStream is = cr.openInputStream(f.uri)) {
                                if (is != null) {
                                    populateRecipeJsonMeta(item, kind, new String(readAllBytes(is), StandardCharsets.UTF_8));
                                }
                            } catch (Exception e) {
                                Log.w(TAG, "Unable to read SAF recipe metadata", e);
                            }
                        }
                        filesArray.put(item);
                    }
                } else {
                    File dir = getDefaultRecipesDir();
                    storagePath = dir.getAbsolutePath();
                    File[] list = dir.listFiles();
                    if (list != null) {
                        Arrays.sort(list, Comparator.comparingLong(File::lastModified).reversed());
                        for (File f : list) {
                            if (!f.isFile()) continue;
                            String name = f.getName();
                            String kind = classifyFile(name);
                            JSONObject item = new JSONObject();
                            item.put("name", name);
                            item.put("path", f.getAbsolutePath());
                            item.put("sizeBytes", f.length());
                            item.put("updatedAt", formatIsoUtc(f.lastModified()));
                            item.put("kind", kind);
                            if ("recipe".equals(kind) && f.length() < 1024 * 1024) {
                                try {
                                    populateRecipeJsonMeta(item, kind, readAllUtf8(f));
                                } catch (Exception e) {
                                    Log.w(TAG, "Unable to read recipe file metadata", e);
                                }
                            }
                            filesArray.put(item);
                        }
                    }
                }

                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("platform", "android");
                res.put("storagePath", storagePath);
                res.put("canOpenSystemFolder", true);
                res.put("canChooseFolder", true);

                SharedPreferences p = prefs();
                String prevType = p.getString(KEY_PREV_TYPE, "none");
                String prevTree = p.getString(KEY_PREV_TREE, "");
                if (!"none".equals(prevType)) {
                    String prevDisplay = "default".equals(prevType)
                        ? getDefaultRecipesDir().getAbsolutePath()
                        : describeTreeUri(Uri.parse(prevTree));
                    if (!prevDisplay.equals(storagePath)) {
                        res.put("previousStoragePath", prevDisplay);
                        res.put("previousFileCount", countFilesInLocation(prevType, prevTree));
                    }
                }
                res.put("locationHistory", new JSONArray(p.getString(KEY_LOCATION_HISTORY, "[]")));

                res.put("files", filesArray);
                return res.toString();
            } catch (Exception e) {
                return buildErrorResponse(e.getMessage() != null ? e.getMessage() : "Unable to read storage folder");
            }
        }

        @JavascriptInterface
        public String writeStorageFile(String filename, String content) {
            try {
                String safe = sanitizeFilename(filename);
                if (safe.isEmpty()) return buildErrorResponse("Invalid filename");
                byte[] bytes = (content != null ? content : "").getBytes(StandardCharsets.UTF_8);
                String savedPath = writeBytesToActive(safe, bytes);
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("path", savedPath);
                return res.toString();
            } catch (Exception e) {
                return buildErrorResponse(e.getMessage() != null ? e.getMessage() : "Write failed");
            }
        }

        @JavascriptInterface
        public String writeStorageFileBase64(String filename, String base64Data) {
            try {
                String safe = sanitizeFilename(filename);
                if (safe.isEmpty()) return buildErrorResponse("Invalid filename");
                byte[] decoded = Base64.decode(base64Data != null ? base64Data : "", Base64.DEFAULT);
                String savedPath = writeBytesToActive(safe, decoded);
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("path", savedPath);
                return res.toString();
            } catch (Exception e) {
                return buildErrorResponse(e.getMessage() != null ? e.getMessage() : "Binary write failed");
            }
        }

        @JavascriptInterface
        public String readStorageFile(String filename) {
            try {
                String safe = sanitizeFilename(filename);
                if (safe.isEmpty()) return buildErrorResponse("Invalid filename");
                Uri activeTree = getActiveTreeUri();
                if (activeTree != null) {
                    Uri targetUri = findSafFile(activeTree, safe);
                    if (targetUri == null) return buildErrorResponse("File not found");
                    try (InputStream is = context.getContentResolver().openInputStream(targetUri)) {
                        if (is == null) return buildErrorResponse("Unable to read document");
                        JSONObject res = new JSONObject();
                        res.put("ok", true);
                        res.put("content", new String(readAllBytes(is), StandardCharsets.UTF_8));
                        return res.toString();
                    }
                }
                File target = resolveSafeDefaultFile(safe);
                if (!target.exists() || !target.isFile()) {
                    return buildErrorResponse("File not found");
                }
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("content", readAllUtf8(target));
                return res.toString();
            } catch (Exception e) {
                return buildErrorResponse(e.getMessage() != null ? e.getMessage() : "Read failed");
            }
        }

        @JavascriptInterface
        public String deleteStorageFile(String filename) {
            try {
                String safe = sanitizeFilename(filename);
                if (safe.isEmpty()) return buildErrorResponse("Invalid filename");
                Uri activeTree = getActiveTreeUri();
                boolean deleted;
                if (activeTree != null) {
                    Uri targetUri = findSafFile(activeTree, safe);
                    deleted = targetUri == null || DocumentsContract.deleteDocument(context.getContentResolver(), targetUri);
                } else {
                    File target = resolveSafeDefaultFile(safe);
                    deleted = !target.exists() || target.delete();
                }
                JSONObject res = new JSONObject();
                res.put("ok", deleted);
                return res.toString();
            } catch (Exception e) {
                return buildErrorResponse(e.getMessage() != null ? e.getMessage() : "Delete failed");
            }
        }

        private boolean tryStartTargetedActivity(@NonNull Intent intent) {
            try {
                if (intent.resolveActivity(context.getPackageManager()) == null) {
                    return false;
                }
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        private boolean tryLaunchUriInDocumentsUi(@NonNull Uri targetUri, @NonNull String mimeType, int extraFlags) {
            String[] preferredPackages = new String[] {
                "com.google.android.documentsui",
                "com.android.documentsui",
                "com.sec.android.app.myfiles"
            };
            PackageManager pm = context.getPackageManager();
            for (String pkg : preferredPackages) {
                Intent pkgIntent = new Intent(Intent.ACTION_VIEW);
                pkgIntent.setDataAndType(targetUri, mimeType);
                pkgIntent.setPackage(pkg);
                pkgIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | extraFlags);
                if (tryStartTargetedActivity(pkgIntent)) {
                    return true;
                }
            }

            Intent baseIntent = new Intent(Intent.ACTION_VIEW);
            baseIntent.setDataAndType(targetUri, mimeType);
            baseIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | extraFlags);
            List<ResolveInfo> matches = pm.queryIntentActivities(baseIntent, 0);
            for (ResolveInfo info : matches) {
                if (info.activityInfo == null) continue;
                String pkg = info.activityInfo.packageName;
                if ("com.google.android.apps.nbu.files".equals(pkg)) continue;
                Intent explicit = new Intent(baseIntent);
                explicit.setComponent(new ComponentName(pkg, info.activityInfo.name));
                if (tryStartTargetedActivity(explicit)) {
                    return true;
                }
            }
            return tryStartTargetedActivity(baseIntent);
        }

        private boolean tryLaunchFolderPickerAtUri(@NonNull Uri initialUri, int extraFlags) {
            String[] docUiPackages = new String[] {
                "com.google.android.documentsui",
                "com.android.documentsui"
            };
            for (String pkg : docUiPackages) {
                Intent browseIntent = new Intent(Intent.ACTION_VIEW, initialUri);
                browseIntent.setPackage(pkg);
                browseIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | extraFlags);
                if (tryStartTargetedActivity(browseIntent)) {
                    return true;
                }
            }
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                for (String pkg : docUiPackages) {
                    Intent docIntent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    docIntent.addCategory(Intent.CATEGORY_OPENABLE);
                    docIntent.setType("*/*");
                    docIntent.setPackage(pkg);
                    docIntent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, initialUri);
                    docIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | extraFlags);
                    if (tryStartTargetedActivity(docIntent)) {
                        return true;
                    }
                }
            }
            return false;
        }

        private boolean trySamsungMyFilesPath(@NonNull String absolutePath) {
            Intent samsungIntent = new Intent("samsung.myfiles.intent.action.OPEN_PATH");
            samsungIntent.setPackage("com.sec.android.app.myfiles");
            samsungIntent.putExtra("path", absolutePath);
            return tryStartTargetedActivity(samsungIntent);
        }

        @JavascriptInterface
        public String openStorageFolder() {
            Uri activeTree = getActiveTreeUri();
            File dir = getDefaultRecipesDir();
            String displayPath = activeTree != null ? describeTreeUri(activeTree) : dir.getAbsolutePath();
            boolean launchedExactFolder = false;
            boolean launchedFilesFallback = false;
            int readGrantFlags =
                Intent.FLAG_GRANT_READ_URI_PERMISSION |
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
                Intent.FLAG_GRANT_PREFIX_URI_PERMISSION;

            // Strategy 1: Open the exact chosen SAF directory inside DocumentsUI / native viewer
            if (activeTree != null) {
                String docId = null;
                try {
                    docId = DocumentsContract.getTreeDocumentId(activeTree);
                } catch (Exception ignored) {
                    docId = null;
                }
                Uri docUri = (docId != null && !docId.isEmpty())
                    ? DocumentsContract.buildDocumentUriUsingTree(activeTree, docId)
                    : activeTree;

                if (docId != null && docId.startsWith("primary:")) {
                    String absPath = "/storage/emulated/0/" + docId.substring("primary:".length());
                    launchedExactFolder = trySamsungMyFilesPath(absPath);
                }
                if (!launchedExactFolder) {
                    launchedExactFolder = tryLaunchUriInDocumentsUi(docUri, DocumentsContract.Document.MIME_TYPE_DIR, readGrantFlags);
                }
                if (!launchedExactFolder) {
                    launchedExactFolder = tryLaunchUriInDocumentsUi(docUri, "resource/folder", readGrantFlags);
                }
                if (!launchedExactFolder) {
                    launchedExactFolder = tryLaunchFolderPickerAtUri(docUri, readGrantFlags);
                }
            } else {
                // Strategy 2: Open our app Recipes DocumentsProvider root or directory directly in Files UI
                String authority = context.getPackageName() + ".documents";
                Uri rootUri = DocumentsContract.buildRootUri(authority, RecipeDocumentsProvider.ROOT_ID);
                Uri treeUri = DocumentsContract.buildTreeDocumentUri(authority, RecipeDocumentsProvider.ROOT_DOC_ID);
                Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, RecipeDocumentsProvider.ROOT_DOC_ID);
                Uri rawDocUri = DocumentsContract.buildDocumentUri(authority, RecipeDocumentsProvider.ROOT_DOC_ID);

                launchedExactFolder = tryLaunchUriInDocumentsUi(rootUri, DocumentsContract.Root.MIME_TYPE_ITEM, readGrantFlags);
                if (!launchedExactFolder) {
                    launchedExactFolder = tryLaunchUriInDocumentsUi(docUri, DocumentsContract.Document.MIME_TYPE_DIR, readGrantFlags);
                }
                if (!launchedExactFolder) {
                    launchedExactFolder = tryLaunchUriInDocumentsUi(rawDocUri, DocumentsContract.Document.MIME_TYPE_DIR, readGrantFlags);
                }
                if (!launchedExactFolder && dir.getAbsolutePath().startsWith("/storage/emulated/")) {
                    launchedExactFolder = trySamsungMyFilesPath(dir.getAbsolutePath());
                }
                if (!launchedExactFolder) {
                    launchedExactFolder = tryLaunchFolderPickerAtUri(docUri, readGrantFlags);
                }
            }

            // Strategy 3: Generic Android Files app fallback only when direct folder intents fail
            if (!launchedExactFolder) {
                Intent filesIntent = new Intent(Intent.ACTION_MAIN);
                filesIntent.addCategory(Intent.CATEGORY_APP_FILES);
                launchedFilesFallback = tryStartTargetedActivity(filesIntent);
                if (!launchedFilesFallback) {
                    String[] knownPackages = new String[] {
                        "com.google.android.documentsui",
                        "com.android.documentsui",
                        "com.sec.android.app.myfiles",
                        "com.google.android.apps.nbu.files"
                    };
                    for (String pkg : knownPackages) {
                        Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(pkg);
                        if (launchIntent != null && tryStartTargetedActivity(launchIntent)) {
                            launchedFilesFallback = true;
                            break;
                        }
                    }
                }
            }

            try {
                JSONObject res = new JSONObject();
                res.put("ok", launchedExactFolder || launchedFilesFallback);
                res.put("storagePath", displayPath);
                if (launchedExactFolder) {
                    res.put("message", "Opened folder: " + displayPath);
                } else if (launchedFilesFallback) {
                    res.put("message", "Opened Files app (location: " + displayPath + ")");
                } else {
                    res.put("message", "Storage folder path: " + displayPath);
                }
                return res.toString();
            } catch (Exception e) {
                return buildErrorResponse("Unable to open folder");
            }
        }

        @JavascriptInterface
        public void setStatusBarColor(String hexColor) {
            if (hexColor == null || hexColor.isEmpty()) return;
            if (context instanceof android.app.Activity) {
                android.app.Activity activity = (android.app.Activity) context;
                activity.runOnUiThread(() -> {
                    try {
                        int color = android.graphics.Color.parseColor(hexColor);
                        activity.getWindow().setStatusBarColor(color);
                    } catch (Exception e) {
                        Log.w(TAG, "Invalid status bar color", e);
                    }
                });
            }
        }

        @JavascriptInterface
        public String fetchUrl(String targetUrl) {
            return fetchPublicResource(targetUrl, false);
        }

        @JavascriptInterface
        public void fetchImageAsync(String requestId, String targetUrl) {
            new Thread(() -> {
                String response = fetchPublicResource(targetUrl, true);
                if (context instanceof MainActivity) {
                    try {
                        ((MainActivity) context).resolveNativeJson(requestId, new JSONObject(response));
                    } catch (Exception error) {
                        ((MainActivity) context).resolveNativeJson(requestId, buildErrorJson("Unable to read photo response"));
                    }
                }
            }).start();
        }

        private static String readHttpLine(InputStream input) throws Exception {
            ByteArrayOutputStream line = new ByteArrayOutputStream();
            int next;
            while ((next = input.read()) != -1 && next != '\n') {
                if (line.size() >= 8192) throw new IOException("HTTP header line too long");
                if (next != '\r') line.write(next);
            }
            return next == -1 && line.size() == 0 ? null : line.toString("UTF-8");
        }

        private static boolean isPublicFetchAddress(InetAddress address) {
            if (address.isLoopbackAddress() || address.isLinkLocalAddress()
                || address.isSiteLocalAddress() || address.isAnyLocalAddress() || address.isMulticastAddress()) {
                return false;
            }
            byte[] bytes = address.getAddress();
            int first = bytes[0] & 0xff;
            int second = bytes[1] & 0xff;
            if (bytes.length == 16) return (first & 0xfe) != 0xfc;
            return first != 0 && first < 240 && !(first == 100 && (second & 0xc0) == 64)
                && !(first == 198 && (second == 18 || second == 19));
        }

        private String fetchPublicResource(String targetUrl, boolean image) {
            try {
                String currentUrl = targetUrl;
                int status = 0;
                String responseBody = "";

                for (int hop = 0; hop < 6; hop++) {
                    URL url = new URL(currentUrl);
                    url.toURI();
                    String protocol = url.getProtocol();
                    boolean isHttps = "https".equalsIgnoreCase(protocol);
                    boolean isHttp = "http".equalsIgnoreCase(protocol);
                    if (!isHttps && !isHttp) {
                        return buildErrorResponse("Unsupported URL scheme");
                    }
                    if (url.getUserInfo() != null && !url.getUserInfo().isEmpty()) {
                        return buildErrorResponse("Blocked URL credentials");
                    }
                    String host = url.getHost();
                    if (host == null || host.isEmpty() || !host.matches("^[A-Za-z0-9.-]+$")) {
                        return buildErrorResponse("Invalid URL host");
                    }
                    int port = url.getPort() == -1 ? (isHttps ? 443 : 80) : url.getPort();
                    if (port != 80 && port != 443) {
                        return buildErrorResponse("Unsupported port");
                    }
                    InetAddress[] resolvedAll = InetAddress.getAllByName(host);
                    if (resolvedAll == null || resolvedAll.length == 0) {
                        return buildErrorResponse("Host resolution failed");
                    }
                    InetAddress pinnedAddress = null;
                    for (InetAddress candidate : resolvedAll) {
                        if (!isPublicFetchAddress(candidate)) {
                            return buildErrorResponse("Blocked private or local address");
                        }
                        if (pinnedAddress == null) {
                            pinnedAddress = candidate;
                        }
                    }

                    String pathAndQuery = (url.getPath() == null || url.getPath().isEmpty()) ? "/" : url.getPath();
                    if (url.getQuery() != null && !url.getQuery().isEmpty()) {
                        pathAndQuery = pathAndQuery + "?" + url.getQuery();
                    }

                    try (java.net.Socket rawSock = new java.net.Socket()) {
                        rawSock.connect(new java.net.InetSocketAddress(pinnedAddress, port), 8000);
                        try (
                            java.net.Socket socket = isHttps
                                ? ((javax.net.ssl.SSLSocketFactory) javax.net.ssl.SSLSocketFactory.getDefault()).createSocket(rawSock, host, port, true)
                                : rawSock
                        ) {
                            socket.setSoTimeout(10000);
                            if (socket instanceof javax.net.ssl.SSLSocket) {
                                javax.net.ssl.SSLSocket tls = (javax.net.ssl.SSLSocket) socket;
                                javax.net.ssl.SSLParameters parameters = tls.getSSLParameters();
                                parameters.setEndpointIdentificationAlgorithm("HTTPS");
                                tls.setSSLParameters(parameters);
                            }
                            StringBuilder req = new StringBuilder();
                            req.append("GET ").append(pathAndQuery).append(" HTTP/1.0\r\n");
                            req.append("Host: ").append(url.getAuthority()).append("\r\n");
                            req.append("User-Agent: Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36\r\n");
                            req.append(image ? "Accept: image/webp,image/png,image/jpeg,image/gif\r\n"
                                : "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8\r\n");
                            req.append("Accept-Encoding: identity\r\n");
                            req.append("Connection: close\r\n\r\n");
                            OutputStream os = socket.getOutputStream();
                            os.write(req.toString().getBytes(StandardCharsets.UTF_8));
                            os.flush();

                            InputStream reader = new BufferedInputStream(socket.getInputStream());
                            String statusLine = readHttpLine(reader);
                            if (statusLine == null) {
                                return buildErrorResponse("Empty HTTP response");
                            }
                            String[] statusParts = statusLine.split(" ");
                            status = statusParts.length >= 2 ? Integer.parseInt(statusParts[1]) : 0;
                            String redirectLocation = null;
                            String headerLine;
                            String mimeType = "";
                            while ((headerLine = readHttpLine(reader)) != null && !headerLine.isEmpty()) {
                                int colonIdx = headerLine.indexOf(':');
                                if (colonIdx <= 0) continue;
                                String name = headerLine.substring(0, colonIdx).trim();
                                String value = headerLine.substring(colonIdx + 1).trim();
                                if ("location".equalsIgnoreCase(name)) redirectLocation = value;
                                if ("content-type".equalsIgnoreCase(name)) mimeType = value.split(";", 2)[0].trim().toLowerCase(java.util.Locale.ROOT);
                            }
                            if ((status == 301 || status == 302 || status == 303 || status == 307 || status == 308)
                                && redirectLocation != null && !redirectLocation.isEmpty()) {
                                currentUrl = new URL(url, redirectLocation).toString();
                                continue;
                            }
                            if (image && (status < 200 || status >= 300 || !mimeType.matches("image/(jpeg|png|webp|gif|avif)"))) {
                                return buildErrorResponse("Unsupported photo response");
                            }
                            ByteArrayOutputStream body = new ByteArrayOutputStream();
                            byte[] chunk = new byte[8192];
                            int limit = (image ? 10 : 4) * 1024 * 1024;
                            int readCount;
                            while ((readCount = reader.read(chunk)) != -1) {
                                if (body.size() + readCount > limit) {
                                    if (image) return buildErrorResponse("Photo exceeds download limit");
                                    break;
                                }
                                body.write(chunk, 0, readCount);
                            }
                            if (image) {
                                JSONObject response = new JSONObject();
                                response.put("ok", true);
                                response.put("mimeType", mimeType);
                                response.put("base64Data", Base64.encodeToString(body.toByteArray(), Base64.NO_WRAP));
                                return response.toString();
                            }
                            responseBody = body.toString("UTF-8");
                        }
                    }
                    break;
                }

                JSONObject res = new JSONObject();
                res.put("ok", status >= 200 && status < 300);
                res.put("status", status);
                res.put("finalUrl", currentUrl);
                res.put("html", responseBody);
                if (status < 200 || status >= 300) {
                    res.put("error", "HTTP " + status);
                }
                return res.toString();
            } catch (Exception e) {
                String msg = e.getMessage() != null ? e.getMessage() : "Network error";
                return buildErrorResponse(msg);
            }
        }
    }
}
