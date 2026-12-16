import { useRef, useEffect, useState } from 'react';
import { Platform, AppState } from 'react-native';
import { knownLights, lightRevision } from '../../core/lightEffects.ts';
import { DemoProtocolRunner } from '../session/DemoPlayback.ts';
import { PatrolRunner } from '../session/PatrolRunner.ts';
import { AutomationRunner } from '../../core/automation.ts';
import type { Recipe, RunSnapshot } from '../../core/automation.ts';
import type { AutomationOwnerPanel } from '../session/runningSources.ts';
import type { AutomationPanelProps } from './protocolTypes.ts';
export function useProtocolPlayback({
  kind,
  port,
  snapshot,
  stopToken,
  onRunning,
  onMessage,
  registerCancel,
  beforeStart,
}: AutomationPanelProps) {
  const mounted = useRef(true);
  const startEpoch = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      startEpoch.current++;
    };
  }, []);
  const currentSnapshot = useRef(snapshot);
  currentSnapshot.current = snapshot;
  const sensorSnapshot = useRef(snapshot.sensors);
  sensorSnapshot.current = snapshot.sensors;
  const runOwner = useRef<AutomationOwnerPanel>('Sequences');
  const [run, setRun] = useState<RunSnapshot>();
  const callbacks = useRef({ onRunning, onMessage });
  callbacks.current = { onRunning, onMessage };
  const [runner] = useState(() => {
    const changed = (state: RunSnapshot) => {
      setRun(state);
      callbacks.current.onRunning(
        ['preparing', 'running'].includes(state.status)
          ? `${state.name} · ${state.step || state.status}`
          : '',
        runOwner.current,
      );
      if (state.error || state.status === 'completed')
        callbacks.current.onMessage(
          state.error ? `Run ${state.status}: ${state.error}` : `Run ${state.status}.`,
        );
    };
    const create = (publish: (state: RunSnapshot) => void) =>
      snapshot.demo
        ? new DemoProtocolRunner(port, publish)
        : new AutomationRunner(
            {
              get parked() {
                return port.parked;
              },
              get parkAnimation() {
                return port.parkAnimation;
              },
              lightState: () => knownLights(port, currentSnapshot.current.connectionEpoch),
              lightRevision: () => lightRevision(port),
              effectConnection: () =>
                currentSnapshot.current.state === 'ready'
                  ? currentSnapshot.current.connectionEpoch
                  : Symbol(),
              acquireSourceLease: port.acquireSourceLease
                ? (sourceId, drive) => port.acquireSourceLease!(sourceId, drive)
                : undefined,
              renewSourceLease: port.renewSourceLease
                ? (sourceId) => port.renewSourceLease!(sourceId)
                : undefined,
              releaseSourceLease: port.releaseSourceLease
                ? (sourceId) => port.releaseSourceLease!(sourceId)
                : undefined,
              execute: (command, access) => port.execute(command, access),
              armMotion: () => port.armMotion(),
              replaceSources: port.replaceSources ? () => port.replaceSources!() : undefined,
              stop: () => port.stop(),
              subscribeEvents: port.subscribeEvents
                ? (listener) => port.subscribeEvents!(listener)
                : undefined,
              sensorState: () => sensorSnapshot.current,
            },
            publish,
          );
    return kind === 'patrol'
      ? new PatrolRunner(create, () => port.stop(), changed)
      : create(changed);
  });
  useEffect(
    () =>
      registerCancel?.(() => {
        startEpoch.current++;
        void runner.cancel(false);
      }),
    [registerCancel, runner],
  );
  const seenStop = useRef(stopToken);
  useEffect(() => {
    if (seenStop.current !== stopToken) {
      seenStop.current = stopToken;
      startEpoch.current++;
      void runner.cancel(false);
    }
  }, [stopToken, runner]);
  useEffect(() => {
    if (snapshot.state !== 'ready') {
      startEpoch.current++;
      void runner.cancel(false);
    }
  }, [snapshot.state, runner]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const cancel = () => {
      startEpoch.current++;
      void runner.cancel().catch(() => {});
    };
    const visibility = () => {
      if (document.hidden) cancel();
    };
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [runner]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        startEpoch.current++;
        void runner.cancel().catch(() => {});
      }
    });
    return () => {
      listener.remove();
      void runner.cancel().catch(() => {});
    };
  }, [runner]);
  const play = (value: Recipe) => {
    const owner: AutomationOwnerPanel = kind === 'patrol' ? 'Paths & Patrol' : 'Sequences';
    void runner
      .play(value, async () => {
        // Source replacement cancels the previous owner and its pending start.
        // Record this start's generation after that cancellation.
        const starting = beforeStart?.(owner);
        const intent = ++startEpoch.current;
        await starting;
        if (!mounted.current || intent !== startEpoch.current)
          throw new Error('Start canceled; use a fresh action.');
        runOwner.current = owner;
      })
      .catch((e) => onMessage(String(e)));
  };
  const busy = run?.status === 'preparing' || run?.status === 'running';
  return { run, busy, play, runner };
}
