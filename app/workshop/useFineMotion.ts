import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { boundedDrive, nativeBoundedDrive } from '../../core/controlValues.ts';
import type { Command } from '../../core/index.ts';
import { requiresMotionArm } from '../../core/index.ts';
import type { ManualMotionToken } from '../session/ManualMotion.ts';
import type { FineExtrasProps } from './fineControlTypes.ts';
export function useFineMotion({
  page,
  port,
  snapshot,
  execute,
  onMessage,
  registerCancel,
  beforeManualInput,
  manualMotion,
  executeNativePulse,
}: FineExtrasProps) {
  const ready = snapshot.state === 'ready';
  const activePulse = useRef<AbortController | undefined>(undefined);
  useEffect(
    () =>
      registerCancel?.(() => {
        const pulse = activePulse.current;
        activePulse.current = undefined;
        pulse?.abort('replacement-barrier');
      }),
    [registerCancel],
  );
  useEffect(
    () => () => {
      const pulse = activePulse.current;
      activePulse.current = undefined;
      pulse?.abort();
    },
    [page, port],
  );
  useEffect(() => {
    if (!ready) {
      const pulse = activePulse.current;
      activePulse.current = undefined;
      pulse?.abort('replacement-barrier');
    }
  }, [ready]);
  const act = async (f: () => Promise<unknown> | unknown) => {
    try {
      await f();
    } catch (e) {
      onMessage(String(e));
    }
  };
  const send = (build: () => Command) =>
    void act(() => {
      const command = build();
      if (manualMotion.active && requiresMotionArm(command))
        throw new Error('Release active manual motion before another motion action.');
      beforeManualInput?.();
      if (requiresMotionArm(command)) port.armMotion();
      return execute(command);
    });
  const pulse = (build: () => Command) => {
    void (async () => {
      let intent: AbortController | undefined;
      let lease: ManualMotionToken | undefined;
      try {
        if (Platform.OS === 'android' && !executeNativePulse)
          throw new Error(
            'Advanced pulses unavailable: this build lacks the independent native deadline API.',
          );
        const command = build();
        lease = manualMotion.acquire('advanced pulse');
        beforeManualInput?.();
        intent = new AbortController();
        activePulse.current = intent;
        port.armMotion();
        if (Platform.OS === 'android')
          await nativeBoundedDrive(
            () => executeNativePulse!(command),
            manualMotion.guard(lease, () => port.releaseDrive()),
            manualMotion.guard(lease, () => port.stop()),
            intent.signal,
          );
        else
          await boundedDrive(
            () => execute(command),
            manualMotion.guard(lease, () => port.releaseDrive()),
            manualMotion.guard(lease, () => port.stop()),
            { signal: intent.signal },
          );
      } catch (error) {
        if (!intent?.signal.aborted) onMessage(String(error));
      } finally {
        if (activePulse.current === intent) activePulse.current = undefined;
        if (lease) manualMotion.release(lease);
      }
    })();
  };
  return { ready, act, send, pulse };
}
