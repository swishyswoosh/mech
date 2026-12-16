package app.droid.mech;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import java.io.IOException;

/** Local optional launch audio, independent of the controller and Bluetooth. */
final class AndroidLaunchSound implements LaunchSound.Player {

  private final MediaPlayer media;
  private final AudioManager audio;
  private final Handler handler = new Handler(Looper.getMainLooper());
  private AudioFocusRequest focus;
  private Runnable completion;
  private boolean closed;
  private final Runnable timeout = this::finish;

  static LaunchSound.Player create(Context context) {
    AudioManager audio = context.getSystemService(AudioManager.class);
    if (
      audio == null ||
      audio.getRingerMode() != AudioManager.RINGER_MODE_NORMAL ||
      audio.getStreamVolume(AudioManager.STREAM_MUSIC) == 0
    ) return null;
    MediaPlayer media = new MediaPlayer();
    try (AssetFileDescriptor source = context.getAssets().openFd("startup.ogg")) {
      media.setAudioAttributes(
        new AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      );
      media.setDataSource(source.getFileDescriptor(), source.getStartOffset(), source.getLength());
      media.setLooping(false);
      return new AndroidLaunchSound(media, audio);
    } catch (IOException | RuntimeException unavailable) {
      media.release();
      return null;
    }
  }

  private AndroidLaunchSound(MediaPlayer media, AudioManager audio) {
    this.media = media;
    this.audio = audio;
  }

  @Override
  public void play(Runnable completion) {
    this.completion = completion;
    media.setVolume(0.5f, 0.5f);
    media.setOnCompletionListener(ignored -> finish());
    media.setOnErrorListener((ignored, what, extra) -> {
      finish();
      return true;
    });
    media.setOnPreparedListener(ignored -> {
      if (closed) return;
      try {
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
          .setWillPauseWhenDucked(true)
          .setAudioAttributes(
            new AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_MEDIA)
              .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
              .build()
          )
          .setOnAudioFocusChangeListener(change -> {
            if (change < 0) finish();
          }, handler)
          .build();
        if (
          audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        ) media.start();
        else finish();
      } catch (RuntimeException unavailable) {
        finish();
      }
    });
    handler.postDelayed(timeout, 10000);
    media.prepareAsync();
  }

  private void finish() {
    if (!closed && completion != null) completion.run();
  }

  @Override
  public void close() {
    if (closed) return;
    closed = true;
    completion = null;
    handler.removeCallbacks(timeout);
    media.release();
    if (focus != null) audio.abandonAudioFocusRequest(focus);
  }
}
