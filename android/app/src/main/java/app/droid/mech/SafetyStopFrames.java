package app.droid.mech;

/** Bounds the total bytes accepted for a native watchdog stop batch. */
final class SafetyStopFrames {

  static final int MAX_BYTES = 128;

  static void validate(byte[] frames) {
    if (
      frames == null || frames.length == 0 || frames.length > MAX_BYTES
    ) throw new IllegalArgumentException("Safety stop must contain 1..128 framed bytes");
  }
}
