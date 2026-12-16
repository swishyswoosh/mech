import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIGHT_EFFECT,
  validateLightEffect,
  lightEffectValues,
  selectedLightCommand,
} from '../../core/lightEffects.ts';
test('pulse reaches high and low brightness while flash changes only at half cycles', () => {
  const effect = { ...DEFAULT_LIGHT_EFFECT, mode: 'pulse' as const };
  assert.deepEqual(lightEffectValues([200, 100, 0], effect, 0), [200, 100, 0]);
  assert.deepEqual(lightEffectValues([200, 100, 0], effect, 500), [0, 0, 0]);
  assert.deepEqual(lightEffectValues([200, 100, 0], effect, 1000), [200, 100, 0]);
  assert.deepEqual(lightEffectValues([200], { ...effect, mode: 'flash' }, 499), [200]);
  assert.deepEqual(lightEffectValues([200], { ...effect, mode: 'flash' }, 500), [0]);
});
test('masked effect frames preserve readouts and projector and map rear RGB correctly', () => {
  const cmd = selectedLightCommand(
    [255, 0, 0, 255, 0, 0, 100, 200],
    [true, true, true, true, true, true, false, false],
  );
  assert.deepEqual([...cmd.data], [0, 119, 255, 0, 0, 255, 0, 0]);
  assert.deepEqual(
    [
      ...selectedLightCommand(
        [0, 0, 0, 0, 0, 0, 42, 91],
        [false, false, false, false, false, false, true, true],
      ).data,
    ],
    [0, 136, 42, 91],
  );
});
test('effect validation rejects invalid bounds and malformed channels', () => {
  for (const change of [
    { periodMs: 100 },
    { low: 101 },
    { high: -1 },
    { low: 80, high: 20 },
    { durationMs: 0 },
    { mode: 'unknown' },
    { durationMs: Infinity },
  ])
    assert.throws(() => validateLightEffect({ ...DEFAULT_LIGHT_EFFECT, ...change }));
  assert.throws(() => selectedLightCommand(Array(8).fill(0), Array(8).fill(false)));
  assert.throws(() => selectedLightCommand(Array(8).fill(0), Array(8).fill(1) as never));
});
