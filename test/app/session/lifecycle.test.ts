import test from 'node:test';
import assert from 'node:assert/strict';
import { DroidSession } from '../../../app/session/DroidSession.ts';
import { R2Controller } from '../../../core/controller.ts';
import type { AppSnapshot } from '../../../app/session/types.ts';
import { safetyState } from '../../../app/session/store.ts';

class SessionHarness extends DroidSession {
  install(controller: R2Controller) {
    this.controller = controller;
    this.publish({ state: 'ready' });
  }
  get controllerIdentity() {
    return this.controller;
  }
}
function fixture() {
  const preferences = new Map<string, string>();
  const unexpected = async (): Promise<never> => {
    throw Error('Unexpected transport access');
  };
  const controller = new R2Controller({
    discover: unexpected,
    read: unexpected,
    write: unexpected,
    subscribe: unexpected,
    disconnect: unexpected,
  });
  controller.state = 'ready';
  const session = new SessionHarness({
    factory: { open: unexpected },
    preferences: {
      load: (key) => preferences.get(key) ?? null,
      save: (key, value) => {
        preferences.set(key, value);
      },
    },
  });
  session.install(controller);
  return { session, controller };
}

test('connection collaborator retains the controller through policy adoption and focus changes', async (t) => {
  const { session, controller } = fixture();
  const stop = t.mock.method(controller, 'emergencyStop', async () => {});
  const disconnect = t.mock.method(controller, 'disconnect', async () => {});
  t.after(() => session.disconnect());
  assert.equal(await session.adoptControllerRuntimePolicy(), true);
  assert.equal(session.controllerIdentity, controller);
  session.handleWindowBlur(true);
  await session.handleWindowFocus();
  assert.equal(session.controllerIdentity, controller);
  assert.equal(disconnect.mock.calls.length, 0);
  assert.ok(stop.mock.calls.length > 0);
  assert.equal(session.store.getSnapshot().state, 'ready');
});

test('concurrent disconnects close the owned transport once and leave the live store disconnected', async (t) => {
  const { session, controller } = fixture();
  const calls: string[] = [];
  t.mock.method(controller, 'emergencyStop', async () => {
    calls.push('stop');
  });
  t.mock.method(controller, 'disconnect', async () => {
    calls.push('disconnect');
  });
  await Promise.all([session.disconnect(), session.disconnect()]);
  assert.deepEqual(calls, ['stop', 'disconnect']);
  assert.equal(session.controllerIdentity, undefined);
  assert.equal(session.store.getSnapshot().state, 'disconnected');
});

test('safety selector preserves failure, pause and STOP precedence over activity and arming', () => {
  const details = {
    motionArmed: true,
    stopping: true,
    wheelsValidated: true,
    activity: {
      source: 'automation' as const,
      label: 'Running',
      sources: { automation: 'Running', experience: '' },
    },
  };
  const snapshot: AppSnapshot = { state: 'ready', detail: '', packets: [] };
  assert.equal(safetyState({ ...snapshot, stopFailure: 'failed' }, details), 'failed');
  assert.equal(safetyState({ ...snapshot, state: 'paused' }, details), 'paused');
  assert.equal(safetyState(snapshot, details), 'stopping');
  assert.equal(safetyState(snapshot, { ...details, stopping: false }), 'busy');
  assert.equal(
    safetyState(snapshot, {
      ...details,
      stopping: false,
      activity: { ...details.activity, source: null },
    }),
    'armed',
  );
});

test('maintenance reuses a recent reply, skips active control, and pings only an idle stale connection', async (t) => {
  const { maintainConnection } = await import('../../../app/session/connectionMaintenance.ts');
  const { TelemetryEventStream } = await import('../../../core/telemetryEvents.ts');
  const { controller, session } = fixture();
  t.mock.method(controller, 'emergencyStop', async () => {});
  t.mock.method(controller, 'disconnect', async () => {});
  t.after(() => session.disconnect());
  let polls = 0;
  const ping = t.mock.method(controller, 'command', async () => ({
    did: 16,
    cid: 0,
    flags: 1,
    seq: 1,
    error: 0,
    data: new Uint8Array(),
  }));
  t.mock.method(Date, 'now', () => 60000);
  const host: import('../../../app/session/connectionMaintenance.ts').MaintenanceHost = {
    controller,
    state: 'ready',
    maintenanceBusy: false,
    stopping: false,
    sensorApplying: false,
    manualActive: false,
    activitySource: null,
    lastConnectionReply: { at: 59000, epoch: 1 },
    connectionEpoch: 1,
    telemetry: new TelemetryEventStream(),
    pollBattery: async () => {
      polls++;
    },
    recordLifecycle: () => {},
    stop: async () => {},
  };
  await maintainConnection(host);
  assert.equal(polls, 1);
  assert.equal(ping.mock.calls.length, 0);
  await maintainConnection({ ...host, manualActive: true });
  assert.equal(polls, 1);
  await maintainConnection({ ...host, lastConnectionReply: { at: 20000, epoch: 1 } });
  assert.equal(polls, 2);
  assert.equal(ping.mock.calls.length, 1);
  assert.equal(host.maintenanceBusy, false);
});
