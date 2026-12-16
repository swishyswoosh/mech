package app.droid.mech;

import java.util.function.Supplier;

/** Owns a single launch cue; backgrounding consumes it rather than replaying it. */
public final class LaunchSound {

  public interface Player {
    void play(Runnable completion);
    void close();
  }

  private boolean attempted;
  private Player player;

  public void start(Supplier<Player> factory) {
    if (attempted) return;
    attempted = true;
    try {
      player = factory.get();
      if (player != null) player.play(this::stop);
    } catch (RuntimeException unavailable) {
      stop();
    }
  }

  public void stop() {
    Player current = player;
    player = null;
    if (current != null) current.close();
  }
}
