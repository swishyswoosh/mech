import type { SessionConnectionState } from '../../../app/session/types.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DemoSession, canDemonstrate } from '../../../app/session/DemoSession.ts';
import { DemoPreferences } from '../../../app/session/DemoPreferences.ts';
import { SessionStore } from '../../../app/session/store.ts';
import { commands } from '../../../core/commands.ts';
import { defaultsHudPreferences } from '../../../app/library/preferences.ts';
import { DemoBoundary } from '../../../app/session/DemoBoundary.ts';
import type { ControllerSession } from '../../../app/session/ControllerSession.ts';
import { readLightPresets } from '../../../app/library/lightPresets.ts';

test('offline preset transfer preserves effects and version when another preset was saved concurrently', async () => {
  const { prefs, storage } = fixture();
  const base = {
    id: 'old',
    name: 'Old',
    values: Array(8).fill(100),
    selected: Array(8).fill(true),
  };
  storage.save('lightPresets.v1', JSON.stringify({ version: 1, presets: [base] }));
  const pulse = {
    ...base,
    id: 'pulse',
    name: 'Pulse',
    effect: { mode: 'pulse', periodMs: 1000, low: 10, high: 90, durationMs: null },
  };
  await prefs.save(
    'lightPresets.v1',
    JSON.stringify({
      version: 2,
      presets: [
        {
          ...base,
          effect: { mode: 'steady', periodMs: 1000, low: 0, high: 100, durationMs: null },
        },
        pulse,
      ],
    }),
  );
  storage.save(
    'lightPresets.v1',
    JSON.stringify({ version: 1, presets: [base, { ...base, id: 'other', name: 'Other' }] }),
  );
  await prefs.transfer({ loadPreference: storage.load, savePreference: storage.save });
  const stored = JSON.parse(storage.load('lightPresets.v1')!);
  assert.equal(stored.version, 2);
  const reopened = readLightPresets(storage.load);
  assert.equal(reopened.error, undefined);
  assert.deepEqual(reopened.presets.find((p) => p.id === 'pulse')?.effect, pulse.effect);
  assert.equal(reopened.presets.find((p) => p.id === 'other')?.effect.mode, 'steady');
});

function fixture() {
  const saved = new Map<string, string>();
  const storage = {
    load: (k: string) => saved.get(k) ?? null,
    save: (k: string, v: string) => {
      saved.set(k, v);
    },
  };
  const prefs = new DemoPreferences(storage, (key) => storage.load(key));
  const demo = new DemoSession(prefs);
  return { demo, prefs, saved, storage };
}
test('offline controls update local visuals without telemetry, packets or timers', async (t) => {
  const { demo } = fixture();
  const interval = t.mock.method(globalThis, 'setInterval');
  const events: unknown[] = [];
  demo.subscribeEvents((e) => events.push(e));
  demo.observeCockpitTelemetry();
  await demo.startSensors();
  await demo.ensureAttitudeTelemetry();
  demo.drive(0, 1, 25);
  await demo.setDome(70);
  await demo.setStance('two');
  await demo.execute(commands.leds(1, [255]));
  await demo.execute(commands.audio(184));
  const s = demo.store.getSnapshot();
  assert.equal(s.demo?.dome, 70);
  assert.equal(s.demo?.stance, 'two');
  assert.equal(s.demo?.lights[0], 255);
  assert.equal(s.demo?.playback?.kind, 'sound');
  assert.equal(s.sensors, undefined);
  assert.deepEqual(s.packets, []);
  assert.deepEqual(events, []);
  assert.equal(interval.mock.callCount(), 0);
  await demo.release();
  assert.deepEqual(demo.store.getSnapshot().demo?.drive, [0, 0]);
});
test('revocation fences retained callbacks and erases every transient offline value', async () => {
  const { demo } = fixture();
  let cancellations = 0;
  demo.registerCancel(() => cancellations++);
  demo.drive(1, 1);
  await demo.setDome(90);
  demo.validateWheels();
  await demo.execute(commands.animation(21));
  demo.revoke();
  await demo.setDome(-60);
  demo.drive(1, 1);
  await demo.execute(commands.audio(184));
  assert.equal(cancellations, 1);
  assert.equal(demo.store.getSnapshot().safety.canControl, false);
  assert.equal(demo.store.getSnapshot().demo?.dome, 0);
  assert.equal(demo.store.getSnapshot().demo?.playback, undefined);
  assert.deepEqual(demo.store.getSnapshot().demo?.drive, [0, 0]);
});
test('only allowed edits persist; offline gear, route and calibration do not transfer', async () => {
  const { demo, prefs, saved, storage } = fixture();
  const settings = {
    version: 1,
    hud: defaultsHudPreferences(),
    interface: { theme: 'dark', defaultSpeed: 25, largeLabels: false },
  };
  storage.save('controllerSettings', JSON.stringify(settings));
  settings.hud.gear = 2;
  settings.hud.soundboard[0] = 'sound:42';
  settings.interface.theme = 'light';
  await demo.savePreference('controllerSettings', JSON.stringify(settings));
  for (const key of [
    'lightPresets.v1',
    'automation.recipes.v1',
    'device.light-recipe.v1',
    'hudIntensity',
    'depotEnabled',
  ])
    await demo.savePreference(key, 'saved');
  for (const key of [
    'automation.path.v1',
    'wheelCalibration',
    'libraryFavorites',
    'experience.environment',
  ])
    await demo.savePreference(key, 'temporary');
  const reopened = new DemoPreferences(storage, (k) => storage.load(k));
  assert.equal(reopened.load('lightPresets.v1'), 'saved');
  assert.equal(reopened.load('automation.path.v1'), null);
  const writes = new Map<string, string>();
  await prefs.transfer({
    loadPreference: (k) => saved.get(k) ?? null,
    savePreference: (k, v) => {
      writes.set(k, v);
    },
  });
  const transferred = JSON.parse(writes.get('controllerSettings')!);
  assert.equal(transferred.hud.gear, 0);
  assert.equal(transferred.hud.soundboard[0], 'sound:42');
  assert.equal(transferred.interface.theme, 'light');
  assert.deepEqual(
    [...writes.keys()].sort(),
    [
      'controllerSettings',
      'lightPresets.v1',
      'automation.recipes.v1',
      'device.light-recipe.v1',
      'hudIntensity',
      'depotEnabled',
    ].sort(),
  );
});
test('offline controls are never admitted for connecting, paused, failed or retained-stop sessions', () => {
  for (const state of [
    'ready',
    'scanning',
    'connecting',
    'paused',
    'failed',
    'stopping',
    'sleeping',
    'sleep-requested',
    'awaiting-restart',
  ] as const) {
    assert.equal(
      canDemonstrate(new SessionStore({ state, detail: '', packets: [] }).getSnapshot()),
      false,
      state,
    );
  }
  for (const state of ['disconnected'] as const) {
    const s = new SessionStore({ state, detail: '', packets: [] }).getSnapshot();
    assert.equal(canDemonstrate(s), true);
    assert.equal(canDemonstrate({ ...s, stopFailure: 'unconfirmed' }), false);
  }
});
test('connection retires held offline input before opening the real session and transfers only saved edits', async () => {
  const { storage } = fixture();
  const store = new SessionStore({ state: 'disconnected', detail: '', packets: [] });
  const state = (value: SessionConnectionState) =>
    store.update(
      { state: value, detail: '', packets: [] },
      {
        motionArmed: false,
        stopping: false,
        wheelsValidated: false,
        activity: { source: null, label: '', sources: { automation: '', experience: '' } },
      },
    );
  const calls: string[] = [];
  let demo: ControllerSession;
  const real = {
    store,
    localPreferences: storage,
    loadPreference: storage.load,
    savePreference: storage.save,
    authorizedDroids: async () => [],
    connect: async () => {
      assert.equal(demo.store.getSnapshot().safety.canControl, false);
      calls.push('connect');
      state('connecting');
      await Promise.resolve();
      state('ready');
    },
    execute: async () => {
      calls.push('execute');
    },
    drive: () => {
      calls.push('drive');
    },
  } as unknown as ControllerSession;
  const boundary = new DemoBoundary(real);
  const detach = boundary.attach();
  demo = boundary.getSnapshot().session;
  demo.drive(0, 1);
  await demo.savePreference('lightPresets.v1', 'saved');
  await demo.savePreference('automation.path.v1', 'temporary');
  await demo.connect([]);
  demo.drive(0, 1);
  await demo.execute(commands.head(45));
  assert.deepEqual(calls, ['connect']);
  assert.equal(boundary.getSnapshot().session, real);
  assert.equal(storage.load('lightPresets.v1'), 'saved');
  assert.equal(storage.load('automation.path.v1'), null);
  state('failed');
  assert.equal(boundary.getSnapshot().session, real);
  state('disconnected');
  assert.notEqual(boundary.getSnapshot().session, demo);
  assert.deepEqual(boundary.getSnapshot().session.store.getSnapshot().demo?.drive, [0, 0]);
  detach();
});
test('queued transient writes cannot refill a retired offline session', async () => {
  const { demo, prefs } = fixture();
  const save = demo.savePreference('automation.path.v1', 'old route');
  demo.revoke();
  prefs.resetTransient();
  await save;
  assert.equal(prefs.load('automation.path.v1'), null);
});
test('unreadable saved offline edits do not prevent controls or destroy original bytes', async () => {
  const saved = new Map([['demoEdits.v1', 'broken']]);
  const prefs = new DemoPreferences(
    {
      load: (k) => saved.get(k) ?? null,
      save: (k, v) => {
        saved.set(k, v);
      },
    },
    () => null,
  );
  const demo = new DemoSession(prefs);
  await demo.setDome(30);
  assert.equal(demo.store.getSnapshot().demo?.dome, 30);
  await assert.rejects(prefs.save('hudIntensity', '0.5'), /saved offline/i);
  assert.equal(saved.get('demoEdits.v1'), 'broken');
});
test('legacy saved gear survives an offline theme edit while offline shifter changes do not', async () => {
  const { prefs, storage } = fixture();
  const hud = defaultsHudPreferences();
  hud.gear = 2;
  storage.save('cockpitPreferences', JSON.stringify(hud));
  await prefs.save(
    'controllerSettings',
    JSON.stringify({ version: 1, hud: { ...hud, gear: 0 }, interface: { theme: 'light' } }),
  );
  await prefs.transfer({ loadPreference: storage.load, savePreference: storage.save });
  assert.equal(JSON.parse(storage.load('controllerSettings')!).hud.gear, 2);
});
test('only edited protocols transfer, preserving target entries and rejecting conflicting edits', async () => {
  const { prefs, storage } = fixture();
  const name = 'automation.recipes.v1';
  storage.save(
    name,
    JSON.stringify([
      { name: 'Untouched', steps: [1] },
      { name: 'Edited', steps: [1] },
    ]),
  );
  await prefs.save(
    name,
    JSON.stringify([
      { name: 'Untouched', steps: [1] },
      { name: 'Edited', steps: [2] },
    ]),
  );
  storage.save(
    name,
    JSON.stringify([
      { name: 'Target only', steps: [3] },
      { name: 'Edited', steps: [1] },
    ]),
  );
  await prefs.transfer({ loadPreference: storage.load, savePreference: storage.save });
  assert.deepEqual(JSON.parse(storage.load(name)!), [
    { name: 'Target only', steps: [3] },
    { name: 'Edited', steps: [2] },
  ]);
  await prefs.save(
    name,
    JSON.stringify([
      { name: 'Target only', steps: [3] },
      { name: 'Edited', steps: [4] },
    ]),
  );
  storage.save(name, JSON.stringify([{ name: 'Edited', steps: [5] }]));
  await assert.rejects(
    prefs.transfer({ loadPreference: storage.load, savePreference: storage.save }),
    /changed/,
  );
  assert.deepEqual(JSON.parse(storage.load(name)!), [{ name: 'Edited', steps: [5] }]);
});
test('external connection transfers saved edits before presenting real controls and reports connection failures', async () => {
  const { storage } = fixture();
  const store = new SessionStore({ state: 'disconnected', detail: '', packets: [] });
  const real = {
    store,
    localPreferences: storage,
    loadPreference: storage.load,
    savePreference: storage.save,
    authorizedDroids: async () => [],
    connect: async () => {
      throw Error('Pairing canceled');
    },
  } as unknown as ControllerSession;
  const boundary = new DemoBoundary(real);
  const detach = boundary.attach();
  await boundary.getSnapshot().session.connect([]);
  assert.match(boundary.getSnapshot().error, /Pairing canceled/);
  await boundary.getSnapshot().session.savePreference('hudIntensity', '0.6');
  store.update(
    { state: 'ready', detail: '', packets: [] },
    {
      motionArmed: false,
      stopping: false,
      wheelsValidated: false,
      activity: { source: null, label: '', sources: { automation: '', experience: '' } },
    },
  );
  assert.equal(boundary.getSnapshot().pending, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boundary.getSnapshot().session, real);
  assert.equal(boundary.getSnapshot().pending, false);
  assert.equal(storage.load('hudIntensity'), '0.6');
  detach();
});
test('selecting a different connected droid cannot receive the previous offline profile edits', async () => {
  const { storage } = fixture();
  const store = new SessionStore({ state: 'disconnected', detail: '', packets: [] });
  const state = (value: SessionConnectionState, id: string) =>
    store.update(
      { state: value, detail: '', packets: [] },
      {
        droidId: id,
        motionArmed: false,
        stopping: false,
        wheelsValidated: false,
        activity: { source: null, label: '', sources: { automation: '', experience: '' } },
      },
    );
  state('disconnected', 'a');
  const writes: unknown[] = [];
  const real = {
    store,
    localPreferences: storage,
    loadPreference: storage.load,
    savePreference: (k: string, v: string) => {
      writes.push([k, v]);
    },
    authorizedDroids: async () => [],
    reconnectDroid: async () => {
      state('disconnected', 'b');
      state('ready', 'b');
    },
  } as unknown as ControllerSession;
  const boundary = new DemoBoundary(real);
  const detach = boundary.attach();
  const demo = boundary.getSnapshot().session;
  await demo.savePreference('hudIntensity', '0.3');
  await demo.reconnectDroid('b', []);
  assert.deepEqual(writes, []);
  assert.ok(storage.load('demoEdits.v1')?.includes('0.3'));
  detach();
});
test('independent offline views preserve each other’s saved edits and concurrent saves during transfer', async () => {
  const { storage } = fixture();
  const a = new DemoPreferences(storage, storage.load);
  const b = new DemoPreferences(storage, storage.load);
  await a.save('hudIntensity', '0.3');
  await b.save('depotEnabled', 'true');
  const c = new DemoPreferences(storage, storage.load);
  assert.equal(c.load('hudIntensity'), '0.3');
  assert.equal(c.load('depotEnabled'), 'true');
  const target = new Map<string, string>();
  let edited = false;
  await c.transfer({
    loadPreference: (k) => target.get(k) ?? null,
    savePreference: async (k, v) => {
      target.set(k, v);
      if (!edited) {
        edited = true;
        await b.save('services', '[]');
      }
    },
  });
  assert.equal(new DemoPreferences(storage, storage.load).load('services'), '[]');
  assert.equal(target.get('hudIntensity'), '0.3');
  assert.equal(target.get('depotEnabled'), 'true');
});
test('failed discovery returns to offline controls only after transport teardown is confirmed', async () => {
  const { DroidSession } = await import('../../../app/session/DroidSession.ts');
  let closes = 0;
  const session = new DroidSession({
    preferences: { load: () => null, save: () => {} },
    factory: {
      authorizedDroids: async () => [],
      open: async () => ({
        id: 'test',
        name: 'Test',
        transport: {
          discover: async () => {
            throw Error('Discovery failed');
          },
          read: async () => new Uint8Array(),
          write: async () => {},
          subscribe: async () => () => {},
          disconnect: async () => {
            closes++;
          },
        },
      }),
    },
  });
  const boundary = new DemoBoundary(session);
  const detach = boundary.attach();
  await boundary.getSnapshot().session.connect([]);
  assert.equal(closes, 1);
  assert.equal(session.store.getSnapshot().state, 'disconnected');
  assert.ok(boundary.getSnapshot().session.store.getSnapshot().demo);
  assert.match(boundary.getSnapshot().error, /Discovery failed/);
  detach();
});
