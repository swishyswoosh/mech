package app.droid.mech;

/** Copies outgoing values so notification callbacks cannot overwrite an in-flight write. */
final class GattWriteValue {

  interface Writer {
    int explicitValue(byte[] value, int type);
  }

  static boolean submit(byte[] value, int type, Writer writer) {
    return writer.explicitValue(value.clone(), type) == 0;
  }
}
