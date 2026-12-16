import app.droid.mech.LaunchSound;

public final class LaunchSoundTest {

  private static class Player implements LaunchSound.Player {

    int plays, closes;
    Runnable finished;

    public void play(Runnable completion) {
      plays++;
      finished = completion;
    }

    public void close() {
      closes++;
    }
  }

  public static void main(String[] args) {
    LaunchSound launch = new LaunchSound();
    Player player = new Player();
    launch.start(() -> player);
    if (player.plays != 1) throw new AssertionError("Fresh launch must play once");
    launch.stop();
    launch.start(() -> {
      throw new AssertionError("Resume must not reopen audio");
    });
    player.finished.run();
    if (player.closes != 1) throw new AssertionError(
      "Background and late completion must close once"
    );
    LaunchSound completed = new LaunchSound();
    Player second = new Player();
    completed.start(() -> second);
    second.finished.run();
    completed.stop();
    if (second.closes != 1) throw new AssertionError("Completed audio must release once");
    LaunchSound absent = new LaunchSound();
    absent.start(() -> null);
    absent.start(() -> {
      throw new AssertionError("Absent audio must not retry on resume");
    });
    LaunchSound failure = new LaunchSound();
    Player broken = new Player() {
      @Override
      public void play(Runnable completion) {
        throw new IllegalStateException("Audio unavailable");
      }
    };
    failure.start(() -> broken);
    if (broken.closes != 1) throw new AssertionError("Failed playback must release");
    failure.start(() -> {
      throw new AssertionError("Failed audio must not replay");
    });
    System.out.println("Launch sound lifecycle checks passed");
  }
}
