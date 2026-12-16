import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LightEffectPlayer } from '../../../app/library/LightEffectPlayer.ts';
import { DEFAULT_LIGHT_EFFECT } from '../../../core/lightEffects.ts';
import { DemoSession } from '../../../app/session/DemoSession.ts';
import { DemoPreferences } from '../../../app/session/DemoPreferences.ts';
import { selectedLightCommand } from '../../../core/lightEffects.ts';
const mask = [true, true, true, false, false, false, false, false];
const session = () =>
  new DemoSession(new DemoPreferences({ load: () => null, save: () => {} }, () => null));
test('finite effect restores selected known lights and leaves other channels unchanged', async () => {
  const s = session();
  await s.execute(selectedLightCommand([20, 30, 40, 4, 5, 6, 7, 8], Array(8).fill(true)));
  const p = new LightEffectPlayer(
    s,
    () => {},
    () => {},
  );
  await p.start([255, 0, 0, 0, 0, 0, 0, 0], mask, {
    ...DEFAULT_LIGHT_EFFECT,
    mode: 'flash',
    durationMs: 30,
  });
  assert.deepEqual(s.store.getSnapshot().demo!.lights, [20, 30, 40, 7, 4, 5, 6, 8]);
  assert.equal(p.running, false);
});
test('cancellation resolves repeated playback and never restarts after focus return', async () => {
  const s = session();
  const p = new LightEffectPlayer(
    s,
    () => {},
    () => {},
  );
  const playing = p.start(Array(8).fill(255), mask, { ...DEFAULT_LIGHT_EFFECT, mode: 'pulse' });
  await new Promise((r) => setTimeout(r, 10));
  s.handleWindowBlur(true);
  await playing;
  await s.handleWindowFocus();
  assert.equal(p.running, false);
  const old = s.store.getSnapshot().demo!.lights;
  await new Promise((r) => setTimeout(r, 110));
  assert.deepEqual(s.store.getSnapshot().demo!.lights, old);
});
test('new source during pending restoration fences the old cleanup', async () => {
  const s = session();
  await s.execute(selectedLightCommand(Array(8).fill(20), Array(8).fill(true)));
  const send = s.executeLightFrame;
  let calls = 0;
  let release!: () => void;
  let entered!: () => void;
  const cleanup = new Promise<void>((r) => {
    entered = r;
  });
  s.executeLightFrame = async (c, current) => {
    if (c.data[2] === 20) {
      entered();
      await new Promise<void>((r) => {
        release = r;
      });
    }
    return send(c, current);
  };
  const p = new LightEffectPlayer(
    s,
    () => {},
    () => {},
  );
  const playing = p.start(Array(8).fill(255), mask, {
    ...DEFAULT_LIGHT_EFFECT,
    mode: 'flash',
    durationMs: 10,
  });
  await cleanup;
  s.cancelLocalSources();
  await s.execute(selectedLightCommand(Array(8).fill(99), mask));
  release();
  await playing;
  assert.deepEqual(s.store.getSnapshot().demo!.lights.slice(0, 3), [99, 99, 99]);
});
test('finite effects cannot admit an expired frame after delayed transport setup', async () => {
  const s = session();
  const send = s.executeLightFrame;
  const frames: number[] = [];
  s.executeLightFrame = async (c, current) => {
    if (c.data[2] === 255) await new Promise((r) => setTimeout(r, 40));
    if (!current || current()) frames.push(c.data[2]);
    return send(c, current);
  };
  await new LightEffectPlayer(
    s,
    () => {},
    () => {},
  ).start(Array(8).fill(255), mask, { ...DEFAULT_LIGHT_EFFECT, mode: 'flash', durationMs: 10 });
  assert.equal(frames.includes(255), false);
});
