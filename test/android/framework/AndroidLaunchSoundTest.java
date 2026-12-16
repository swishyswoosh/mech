package app.droid.mech;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Application;
import android.content.Context;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Looper;
import java.time.Duration;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowMediaPlayer;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = { 26, 35 }, application = Application.class)
public class AndroidLaunchSoundTest {

  private AudioManager audio;
  private MediaPlayer media;
  private LaunchSound owner;

  @Before
  public void setup() {
    audio = RuntimeEnvironment.getApplication().getSystemService(AudioManager.class);
    audio.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
    shadowOf(audio).setStreamVolume(8);
    ShadowMediaPlayer.setMediaInfoProvider(source -> new ShadowMediaPlayer.MediaInfo(1400, 50));
  }

  private void start() throws Exception {
    media = new MediaPlayer();
    media.setDataSource("greeting.ogg");
    var constructor = AndroidLaunchSound.class.getDeclaredConstructor(
      MediaPlayer.class,
      AudioManager.class
    );
    constructor.setAccessible(true);
    LaunchSound.Player backend = constructor.newInstance(media, audio);
    owner = new LaunchSound();
    owner.start(() -> backend);
  }

  @Test
  public void duckableFocusLossCancelsAndReleases() throws Exception {
    start();
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(50));
    var request = shadowOf(audio).getLastAudioFocusRequest().audioFocusRequest;
    assertTrue(request.willPauseWhenDucked());
    assertTrue(media.isPlaying());
    shadowOf(audio)
      .getLastAudioFocusRequest()
      .listener.onAudioFocusChange(AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK);
    assertEquals(ShadowMediaPlayer.State.END, shadowOf(media).getState());
    assertSame(request, shadowOf(audio).getLastAbandonedAudioFocusRequest());
    owner.start(() -> {
      throw new AssertionError("Focus return must not replay");
    });
  }

  @Test
  public void greetingUsesHalfVolumeWithoutChangingMediaVolume() throws Exception {
    int deviceVolume = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
    start();
    assertEquals(0.5f, shadowOf(media).getLeftVolume(), 0.001f);
    assertEquals(0.5f, shadowOf(media).getRightVolume(), 0.001f);
    assertEquals(deviceVolume, audio.getStreamVolume(AudioManager.STREAM_MUSIC));
    owner.stop();
  }

  @Test
  public void focusDenialAndCompletionReleaseThePlayer() throws Exception {
    shadowOf(audio).setNextFocusRequestResponse(AudioManager.AUDIOFOCUS_REQUEST_FAILED);
    start();
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(50));
    assertEquals(ShadowMediaPlayer.State.END, shadowOf(media).getState());
    shadowOf(audio).setNextFocusRequestResponse(AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
    start();
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(1500));
    assertEquals(ShadowMediaPlayer.State.END, shadowOf(media).getState());
  }

  @Test
  public void backgroundDuringPreparationCannotStartLate() throws Exception {
    start();
    var prepared = shadowOf(media).getOnPreparedListener();
    owner.stop();
    prepared.onPrepared(media);
    assertEquals(ShadowMediaPlayer.State.END, shadowOf(media).getState());
    assertNull(shadowOf(audio).getLastAudioFocusRequest());
  }

  @Test
  public void preparationTimeoutAndDecoderErrorRelease() throws Exception {
    ShadowMediaPlayer.setMediaInfoProvider(source -> new ShadowMediaPlayer.MediaInfo(1400, 20000));
    start();
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(10));
    assertEquals(ShadowMediaPlayer.State.END, shadowOf(media).getState());
    start();
    shadowOf(media).invokeErrorListener(MediaPlayer.MEDIA_ERROR_UNKNOWN, 0);
    assertEquals(ShadowMediaPlayer.State.END, shadowOf(media).getState());
  }

  @Test
  public void silentVibrateAndZeroMediaVolumeDoNotCreateAPlayer() {
    Context context = RuntimeEnvironment.getApplication();
    ShadowMediaPlayer.setCreateListener((player, shadow) -> {
      throw new AssertionError("Muted launch created a player");
    });
    audio.setRingerMode(AudioManager.RINGER_MODE_SILENT);
    assertNull(AndroidLaunchSound.create(context));
    audio.setRingerMode(AudioManager.RINGER_MODE_VIBRATE);
    assertNull(AndroidLaunchSound.create(context));
    audio.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
    shadowOf(audio).setStreamVolume(0);
    assertNull(AndroidLaunchSound.create(context));
  }
}
