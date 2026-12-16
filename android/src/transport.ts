import type { NativeEventMap } from './nativeSessionTypes.ts';
import { NativeModules, NativeEventEmitter } from 'react-native';
import { AndroidTransportCore } from '../../core/transports/androidCore.ts';
export const native = NativeModules.R2Ble;
type BleEvents = { [K in keyof NativeEventMap]: [NativeEventMap[K]] };
export const events = new NativeEventEmitter<BleEvents>(native);
export { toBase64, fromBase64 } from '../../core/transports/base64.ts';
export class AndroidTransport extends AndroidTransportCore {
  constructor() {
    super(native, events);
  }
}
