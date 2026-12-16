package app.droid.mech;

import android.content.Context;
import android.content.SharedPreferences;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Serializes disk commits without blocking radio callbacks or stop deadlines. */
final class PreferenceStorage {

  private final ReactApplicationContext context;
  private final ExecutorService preferenceWrites = Executors.newSingleThreadExecutor(task ->
    new Thread(task, "r2-preference-storage")
  );

  PreferenceStorage(ReactApplicationContext context) {
    this.context = context;
  }

  public void savePreference(String key, String value, Promise promise) {
    persistPreference("PREFERENCE_STORAGE", promise, () -> {
      SharedPreferences preferences = context.getSharedPreferences(
        "controller",
        Context.MODE_PRIVATE
      );
      String previous = preferences.getString(key, null);
      boolean saved = false;
      try {
        saved = preferences.edit().putString(key, value).commit();
      } finally {
        // commit() can change SharedPreferences' memory even when disk fails.
        // Restore the cached value before rejecting; apply() schedules the disk restoration.
        if (!saved) {
          SharedPreferences.Editor restore = preferences.edit();
          if (previous == null) restore.remove(key);
          else restore.putString(key, previous);
          restore.apply();
        }
      }
      if (!saved) throw new IllegalStateException("Preference disk commit failed");
    });
  }

  private void persistPreference(String code, Promise promise, Runnable write) {
    try {
      preferenceWrites.execute(() -> {
        try {
          write.run();
          promise.resolve(null);
        } catch (Exception error) {
          promise.reject(code, error.toString());
        }
      });
    } catch (java.util.concurrent.RejectedExecutionException error) {
      promise.reject(code, "Preference storage host is closed");
    }
  }

  public String loadBatteryProfiling() {
    return BatteryProfilingStorage.load(
      context.getSharedPreferences("controller", Context.MODE_PRIVATE)
    );
  }

  public void saveBatteryProfiling(String value, String expected, Promise promise) {
    persistPreference("BATTERY_PROFILING", promise, () ->
      BatteryProfilingStorage.commit(
        context.getSharedPreferences("controller", Context.MODE_PRIVATE),
        value,
        expected
      )
    );
  }

  void close() {
    preferenceWrites.shutdown();
  }
}
