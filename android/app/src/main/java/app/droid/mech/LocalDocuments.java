package app.droid.mech;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import java.io.InputStream;
import java.util.ArrayList;

/** Owns local document pickers and their pending results independently of GATT. */
final class LocalDocuments {

  private final ReactApplicationContext context;

  LocalDocuments(ReactApplicationContext context) {
    this.context = context;
  }

  private Promise documentPromise;
  private boolean documentMultiple;
  private Promise exportPromise;
  private String exportText;
  private static final int LOCAL_JSON_REQUEST = 8271;
  private static final int EXPORT_JSON_REQUEST = 8272;

  private void documentResult(int requestCode, int resultCode, Intent data) {
    if (requestCode == EXPORT_JSON_REQUEST) {
      final Promise pending = exportPromise;
      final String text = exportText;
      exportPromise = null;
      exportText = null;
      if (pending == null) return;
      if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
        pending.reject("LOCAL_CONTENT", "Local file export cancelled");
        return;
      }
      new Thread(() -> {
        try {
          LocalContent.commitJson(
            context.getContentResolver().openOutputStream(data.getData(), "wt"),
            text
          );
          pending.resolve(null);
        } catch (Exception error) {
          pending.reject("LOCAL_CONTENT", error.toString());
        }
      }, "r2-local-export").start();
      return;
    }
    if (requestCode != LOCAL_JSON_REQUEST) return;
    final Promise pending = documentPromise;
    final boolean multiple = documentMultiple;
    documentPromise = null;
    if (pending == null) return;
    if (
      resultCode != Activity.RESULT_OK ||
      data == null ||
      (data.getData() == null && data.getClipData() == null)
    ) {
      pending.reject("LOCAL_CONTENT", "Local file selection cancelled");
      return;
    }
    // Local document reads run outside both the UI thread and radio/safety handler.
    new Thread(() -> {
      try {
        ArrayList<Uri> uris = new ArrayList<>();
        if (data.getClipData() != null) {
          for (int i = 0; i < data.getClipData().getItemCount(); i++) uris.add(
            data.getClipData().getItemAt(i).getUri()
          );
        } else uris.add(data.getData());
        if (uris.size() > 3) throw new IllegalArgumentException(
          "Choose at most three local JSON files"
        );
        WritableArray files = Arguments.createArray();
        String first = null;
        int size = 0;
        for (Uri uri : uris) {
          String text;
          try (InputStream stream = context.getContentResolver().openInputStream(uri)) {
            if (stream == null) throw new IllegalStateException(
              "Selected local document is unavailable"
            );
            text = LocalContent.readJson(stream);
          }
          size += LocalContent.utf8Size(text);
          if (size > 2_000_000) throw new IllegalArgumentException(
            "Selected files exceed 2 MB in total"
          );
          if (first == null) first = text;
          String name = "local.json";
          try (
            Cursor cursor = context
              .getContentResolver()
              .query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)
          ) {
            if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
          }
          WritableMap file = Arguments.createMap();
          file.putString("name", name);
          file.putString("text", text);
          files.pushMap(file);
        }
        pending.resolve(multiple ? files : first);
      } catch (Exception error) {
        pending.reject("LOCAL_CONTENT", error.toString());
      }
    }, "r2-local-import").start();
  }

  public void importLocalJson(Promise promise) {
    openLocalJson(false, promise);
  }

  public void importLocalJsonFiles(Promise promise) {
    openLocalJson(true, promise);
  }

  private void openLocalJson(boolean multiple, Promise promise) {
    UiThreadUtil.runOnUiThread(() -> {
      if (documentPromise != null || exportPromise != null) {
        promise.reject("LOCAL_CONTENT", "A local file picker is already open");
        return;
      }
      Activity activity = context.getCurrentActivity();
      if (activity == null) {
        promise.reject("LOCAL_CONTENT", "No foreground activity for local file picker");
        return;
      }
      Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
      intent.addCategory(Intent.CATEGORY_OPENABLE);
      intent.setType("*/*");
      intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
        "application/json",
        "text/json",
        "text/plain",
      });
      intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
      intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
      documentMultiple = multiple;
      documentPromise = promise;
      try {
        ((MainActivity) activity).launchDocument(intent, result ->
          documentResult(LOCAL_JSON_REQUEST, result.getResultCode(), result.getData())
        );
      } catch (Exception error) {
        documentPromise = null;
        promise.reject("LOCAL_CONTENT", error.toString());
      }
    });
  }

  public void exportLocalJson(String name, String text, Promise promise) {
    UiThreadUtil.runOnUiThread(() -> {
      if (documentPromise != null || exportPromise != null) {
        promise.reject("LOCAL_CONTENT", "A local file picker is already open");
        return;
      }
      Activity activity = context.getCurrentActivity();
      if (activity == null) {
        promise.reject("LOCAL_CONTENT", "No foreground activity for export");
        return;
      }
      if (LocalContent.utf8Size(text) > 2_000_000) {
        promise.reject("LOCAL_CONTENT", "Local JSON export is limited to 2 MB");
        return;
      }
      Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
      intent.addCategory(Intent.CATEGORY_OPENABLE);
      intent.setType("application/json");
      intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
      intent.putExtra(Intent.EXTRA_TITLE, name.replaceAll("[^A-Za-z0-9._-]", "_"));
      exportPromise = promise;
      exportText = text;
      try {
        ((MainActivity) activity).launchDocument(intent, result ->
          documentResult(EXPORT_JSON_REQUEST, result.getResultCode(), result.getData())
        );
      } catch (Exception error) {
        exportPromise = null;
        exportText = null;
        promise.reject("LOCAL_CONTENT", error.toString());
      }
    });
  }

  public void hashLocalText(String text, Promise promise) {
    new Thread(() -> {
      try {
        WritableMap out = Arguments.createMap();
        out.putString("sha256", LocalContent.sha256(text));
        out.putInt("bytes", LocalContent.utf8Size(text));
        promise.resolve(out);
      } catch (Exception error) {
        promise.reject("LOCAL_CONTENT", error.toString());
      }
    }, "r2-local-hash").start();
  }

  void invalidate() {
    if (documentPromise != null) {
      documentPromise.reject("LOCAL_CONTENT", "Bridge invalidated");
      documentPromise = null;
    }
    if (exportPromise != null) {
      exportPromise.reject("LOCAL_CONTENT", "Bridge invalidated");
      exportPromise = null;
      exportText = null;
    }
  }
}
