package org.openrecipebook.app;

import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract.Document;
import android.provider.DocumentsContract.Root;
import android.provider.DocumentsProvider;
import android.webkit.MimeTypeMap;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Locale;

/** Exposes the app's default recipes directory as a browsable Android DocumentsProvider root. */
public class RecipeDocumentsProvider extends DocumentsProvider {
    public static final String ROOT_ID = "recipes_root";
    public static final String ROOT_DOC_ID = "root";
    private static final String FILE_DOC_PREFIX = "file:";

    private static final String[] DEFAULT_ROOT_PROJECTION = new String[] {
        Root.COLUMN_ROOT_ID,
        Root.COLUMN_MIME_TYPES,
        Root.COLUMN_FLAGS,
        Root.COLUMN_ICON,
        Root.COLUMN_TITLE,
        Root.COLUMN_SUMMARY,
        Root.COLUMN_DOCUMENT_ID
    };

    private static final String[] DEFAULT_DOCUMENT_PROJECTION = new String[] {
        Document.COLUMN_DOCUMENT_ID,
        Document.COLUMN_MIME_TYPE,
        Document.COLUMN_DISPLAY_NAME,
        Document.COLUMN_LAST_MODIFIED,
        Document.COLUMN_FLAGS,
        Document.COLUMN_SIZE
    };

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Cursor queryRoots(@Nullable String[] projection) throws FileNotFoundException {
        Context ctx = getContext();
        if (ctx == null) {
            throw new FileNotFoundException("Missing provider context");
        }
        File dir = MainActivity.resolveDefaultRecipesDir(ctx);
        MatrixCursor result = new MatrixCursor(projection != null ? projection : DEFAULT_ROOT_PROJECTION);
        MatrixCursor.RowBuilder row = result.newRow();
        row.add(Root.COLUMN_ROOT_ID, ROOT_ID);
        row.add(Root.COLUMN_DOCUMENT_ID, ROOT_DOC_ID);
        row.add(Root.COLUMN_TITLE, "OpenRecipeBook Recipes");
        row.add(Root.COLUMN_SUMMARY, dir.getAbsolutePath());
        row.add(Root.COLUMN_FLAGS, Root.FLAG_LOCAL_ONLY | Root.FLAG_SUPPORTS_CREATE | Root.FLAG_SUPPORTS_IS_CHILD);
        row.add(Root.COLUMN_MIME_TYPES, "*/*");
        row.add(Root.COLUMN_ICON, R.mipmap.ic_launcher);
        return result;
    }

    @Override
    public Cursor queryDocument(@NonNull String documentId, @Nullable String[] projection) throws FileNotFoundException {
        MatrixCursor result = new MatrixCursor(projection != null ? projection : DEFAULT_DOCUMENT_PROJECTION);
        includeFileRow(result, resolveFileForDocId(documentId), documentId);
        return result;
    }

    @Override
    public Cursor queryChildDocuments(
        @NonNull String parentDocumentId,
        @Nullable String[] projection,
        @Nullable String sortOrder
    ) throws FileNotFoundException {
        File parent = resolveFileForDocId(parentDocumentId);
        if (!parent.isDirectory()) {
            throw new FileNotFoundException("Not a directory: " + parentDocumentId);
        }
        MatrixCursor result = new MatrixCursor(projection != null ? projection : DEFAULT_DOCUMENT_PROJECTION);
        File[] children = parent.listFiles();
        if (children != null) {
            Arrays.sort(children, Comparator.comparingLong(File::lastModified).reversed());
            for (File child : children) {
                if (!child.isFile()) continue;
                includeFileRow(result, child, FILE_DOC_PREFIX + child.getName());
            }
        }
        return result;
    }

    @Override
    public boolean isChildDocument(@NonNull String parentDocumentId, @NonNull String documentId) {
        return ROOT_DOC_ID.equals(parentDocumentId) && documentId.startsWith(FILE_DOC_PREFIX);
    }

    @Override
    public ParcelFileDescriptor openDocument(
        @NonNull String documentId,
        @NonNull String mode,
        @Nullable CancellationSignal signal
    ) throws FileNotFoundException {
        File target = resolveFileForDocId(documentId);
        if (!target.isFile()) {
            throw new FileNotFoundException("Missing recipe file: " + documentId);
        }
        int accessMode = ParcelFileDescriptor.parseMode(mode);
        return ParcelFileDescriptor.open(target, accessMode);
    }

    @Override
    public String createDocument(
        @NonNull String parentDocumentId,
        @NonNull String mimeType,
        @NonNull String displayName
    ) throws FileNotFoundException {
        File parent = resolveFileForDocId(parentDocumentId);
        String safeName = displayName.replace('/', '_').replace('\\', '_').replace("..", "").trim();
        if (safeName.isEmpty()) {
            safeName = "recipe.recipe.json";
        }
        File target = new File(parent, safeName);
        try {
            if (!target.exists() && !target.createNewFile()) {
                throw new FileNotFoundException("Unable to create document: " + safeName);
            }
        } catch (IOException e) {
            throw new FileNotFoundException(e.getMessage() != null ? e.getMessage() : "Create failed");
        }
        return FILE_DOC_PREFIX + target.getName();
    }

    @Override
    public void deleteDocument(@NonNull String documentId) throws FileNotFoundException {
        File target = resolveFileForDocId(documentId);
        if (target.isFile() && !target.delete()) {
            throw new FileNotFoundException("Unable to delete document: " + documentId);
        }
    }

    private File resolveFileForDocId(@NonNull String documentId) throws FileNotFoundException {
        Context ctx = getContext();
        if (ctx == null) {
            throw new FileNotFoundException("Missing provider context");
        }
        File dir = MainActivity.resolveDefaultRecipesDir(ctx);
        if (ROOT_DOC_ID.equals(documentId)) {
            return dir;
        }
        if (documentId.startsWith(FILE_DOC_PREFIX)) {
            String rawName = documentId.substring(FILE_DOC_PREFIX.length());
            String cleanName = new File(rawName).getName();
            File candidate = new File(dir, cleanName);
            if (!cleanName.isEmpty() && candidate.getParentFile() != null && candidate.getParentFile().equals(dir)) {
                return candidate;
            }
        }
        throw new FileNotFoundException("Unknown documentId: " + documentId);
    }

    private void includeFileRow(@NonNull MatrixCursor result, @NonNull File file, @NonNull String docId) {
        MatrixCursor.RowBuilder row = result.newRow();
        row.add(Document.COLUMN_DOCUMENT_ID, docId);
        if (file.isDirectory()) {
            row.add(Document.COLUMN_MIME_TYPE, Document.MIME_TYPE_DIR);
            row.add(Document.COLUMN_DISPLAY_NAME, "OpenRecipeBook Recipes");
            row.add(Document.COLUMN_FLAGS, Document.FLAG_DIR_SUPPORTS_CREATE);
            row.add(Document.COLUMN_SIZE, 0L);
        } else {
            row.add(Document.COLUMN_MIME_TYPE, detectMimeType(file.getName()));
            row.add(Document.COLUMN_DISPLAY_NAME, file.getName());
            row.add(Document.COLUMN_FLAGS, Document.FLAG_SUPPORTS_WRITE | Document.FLAG_SUPPORTS_DELETE);
            row.add(Document.COLUMN_SIZE, file.length());
        }
        row.add(Document.COLUMN_LAST_MODIFIED, file.lastModified());
    }

    private static String detectMimeType(@NonNull String filename) {
        String lower = filename.toLowerCase(Locale.US);
        if (lower.endsWith(".json") || lower.endsWith(".jsonld")) {
            return "application/json";
        }
        int dot = lower.lastIndexOf('.');
        if (dot >= 0 && dot < lower.length() - 1) {
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(lower.substring(dot + 1));
            if (mime != null) return mime;
        }
        return "application/octet-stream";
    }
}
