import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DemoPathRunner, DemoProtocolRunner } from '../../../app/session/DemoPlayback.ts';
import { DemoSession } from '../../../app/session/DemoSession.ts';
import { DemoPreferences } from '../../../app/session/DemoPreferences.ts';
import type { Recipe, RunSnapshot } from '../../../core/automation.ts';
import { panicProtocol } from '../../../core/panic.ts';
import { selectedLightCommand } from '../../../core/lightEffects.ts';

test('stopping Panic preview restores the previous lights while stopping wheels and sound', async () => {
  const { runner, port } = fixture();
  await port.execute(selectedLightCommand([1, 2, 3, 4, 5, 6, 7, 8], Array(8).fill(true)));
  let timeout: ReturnType<typeof setTimeout>;
  let unsubscribe = () => {};
  const lightsStarted = new Promise<void>((resolve, reject) => {
    timeout = setTimeout(() => reject(new Error('Panic preview did not start its lights')), 2000);
    unsubscribe = port.store.subscribe(() => {
      if (port.store.getSnapshot().demo?.lights[0] === 255) resolve();
    });
  });
  const playing = runner.play(
    panicProtocol(2000),
    () => new Promise((resolve) => setTimeout(resolve, 50)),
  );
  try {
    await lightsStarted;
    assert.equal(port.store.getSnapshot().demo?.lights[0], 255);
  } finally {
    clearTimeout(timeout!);
    unsubscribe();
    await runner.cancel();
    await playing;
  }
  assert.deepEqual(port.store.getSnapshot().demo?.lights, [1, 2, 3, 7, 4, 5, 6, 8]);
  assert.deepEqual(port.store.getSnapshot().demo?.drive, [0, 0]);
  assert.equal(port.store.getSnapshot().demo?.playback, undefined);
});
test('path cleanup before a run leaves the demo idle', async () => {
  const runner = new DemoPathRunner(
    () => {},
    () => true,
  );
  await runner.cancel();
  await runner.cancel(false);
  await runner.cancel(true, true);
  assert.deepEqual(runner.snapshot, { status: 'idle', progress: 0, segment: 0 });
});
test('path cancellation still invalidates a pending start without inventing a run', async () => {
  const runner = new DemoPathRunner(
    () => {},
    () => true,
  );
  let ready!: () => void;
  const playing = runner.start(
    {
      version: 1,
      units: 'preview',
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      speedPercent: 20,
      startOrientation: 0,
    },
    () =>
      new Promise<void>((r) => {
        ready = r;
      }),
  );
  await runner.cancel();
  ready();
  await playing;
  assert.equal(runner.snapshot.status, 'idle');
});
test('demo path pause, resume, and stop retain actual run status', async () => {
  const runner = new DemoPathRunner(
    () => {},
    () => true,
  );
  const playing = runner.start({
    version: 1,
    units: 'preview',
    points: [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
    ],
    speedPercent: 20,
    startOrientation: 0,
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(runner.snapshot.status, 'running');
  await runner.cancel(true, true);
  await playing;
  assert.equal(runner.snapshot.status, 'paused');
  const resumed = runner.resume();
  assert.equal(runner.snapshot.status, 'running');
  await runner.cancel();
  await resumed;
  assert.equal(runner.snapshot.status, 'cancelled');
});
const recipe: Recipe = {
  version: 1,
  name: 'Short sound',
  steps: [{ id: 'sound', atMs: 0, durationMs: 30, action: { type: 'audio', sector: 184 } }],
};
function fixture() {
  const port = new DemoSession(
    new DemoPreferences({ load: () => null, save: () => {} }, () => null),
  );
  const states: RunSnapshot[] = [];
  return { port, states, runner: new DemoProtocolRunner(port, (s) => states.push(s)) };
}
test('canceling a pending preview start prevents its resurrection', async () => {
  const { runner, port, states } = fixture();
  let ready!: () => void;
  const playing = runner.play(recipe, () => {
    void runner.cancel();
    return new Promise<void>((resolve) => {
      ready = resolve;
    });
  });
  await runner.cancel();
  ready();
  await playing;
  assert.equal(port.store.getSnapshot().demo?.playback, undefined);
  assert.equal(
    states.some((s) => s.status === 'running'),
    false,
  );
});
test('a completed local protocol clears playback without generating sensor events', async () => {
  const { runner, port, states } = fixture();
  const events: unknown[] = [];
  port.subscribeEvents((e) => events.push(e));
  await runner.play(recipe);
  assert.equal(states.at(-1)?.status, 'completed');
  assert.equal(port.store.getSnapshot().demo?.playback, undefined);
  assert.deepEqual(events, []);
});
test('the protocol Stop action clears simulated sound and drive immediately', async () => {
  const { runner, port } = fixture();
  const playing = runner.play({ ...recipe, steps: [{ ...recipe.steps[0], durationMs: 1000 }] });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(port.store.getSnapshot().demo?.playback);
  await runner.cancel();
  await playing;
  assert.equal(port.store.getSnapshot().demo?.playback, undefined);
  assert.deepEqual(port.store.getSnapshot().demo?.drive, [0, 0]);
});
test('light protocol preview stays cancellable for its duration and leaves no fake playback', async () => {
  const { port } = fixture();
  let finished = false;
  const playing = port
    .runDeviceLightRecipe({ frames: [{ atMs: 0, transitionMs: 500, controls: Array(8).fill(0) }] })
    .then(() => {
      finished = true;
    });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(finished, false);
  await port.stopDeviceLightRecipe();
  await playing;
  assert.equal(finished, true);
  assert.equal(port.store.getSnapshot().demo?.playback, undefined);
});
