import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutomationRunner } from '../../core/automation.ts';
import type { Recipe, RecipeAction, RunSnapshot } from '../../core/automation.ts';
import { assertCommandCurrent } from '../../core/gates.ts';
import { DEFAULT_LIGHT_EFFECT } from '../../core/lightEffects.ts';

const effect: RecipeAction = {
  type: 'light-effect',
  values: Array(8).fill(255),
  selected: Array(8).fill(true),
  effect: { ...DEFAULT_LIGHT_EFFECT, mode: 'flash' },
};
test('expired Protocol light frame is skipped after queue admission without failing the run', async () => {
  let now = 0;
  let calls = 0;
  let stops = 0;
  const sent: number[] = [];
  const states: RunSnapshot[] = [];
  const runner = new AutomationRunner(
    {
      armMotion() {},
      replaceSources: async () => {},
      stop: async () => {
        stops++;
      },
      execute: async (_command, access) => {
        if (++calls === 1) now = 150;
        assertCommandCurrent(access?.current);
        sent.push(now);
      },
    },
    (state) => states.push(state),
    {
      now: () => now,
      wait: async (ms) => {
        now += ms;
      },
    },
  );
  await runner.play({
    version: 2,
    name: 'Delayed flash',
    steps: [{ id: 'flash', atMs: 0, durationMs: 300, action: effect }],
  });
  assert.equal(states.at(-1)?.status, 'completed');
  assert.equal(stops, 0);
  assert.deepEqual(sent, [150, 200, 300]);
});

test('expired dome and wheel starts still fail the run and request STOP', async () => {
  for (const action of [
    { type: 'dome-oscillate', from: 55, to: -55, halfCycleMs: 750 },
    { type: 'forward', speed: 64 },
  ] as RecipeAction[]) {
    let now = 0;
    let stops = 0;
    let writes = 0;
    const states: RunSnapshot[] = [];
    const runner = new AutomationRunner(
      {
        armMotion() {},
        replaceSources: async () => {},
        stop: async () => {
          stops++;
        },
        execute: async (_command, access) => {
          now = 300;
          assertCommandCurrent(access?.current);
          writes++;
        },
      },
      (state) => states.push(state),
      {
        now: () => now,
        wait: async (ms) => {
          now += ms;
        },
      },
    );
    await runner.play({
      version: 2,
      name: 'Delayed motion',
      steps: [{ id: 'motion', atMs: 0, durationMs: 1000, action }],
    });
    assert.equal(states.at(-1)?.status, 'failed');
    assert.match(states.at(-1)?.error ?? '', /deadline/);
    assert.equal(writes, 0);
    assert.equal(stops, 1);
  }
});

test('completed effects cannot restore over a later static light step on cancellation', async () => {
  let now = 0;
  let unblock!: () => void;
  const sent: number[] = [];
  const runner = new AutomationRunner(
    {
      armMotion() {},
      replaceSources: async () => {},
      stop: async () => {},
      lightState: () => Array(8).fill(20),
      execute: async (command, access) => {
        assertCommandCurrent(access?.current);
        if (command.did === 26 && command.cid === 14) sent.push(command.data[2]);
      },
    },
    () => {},
    {
      now: () => now,
      wait: async (ms) => {
        if (now >= 100 && ms > 0)
          await new Promise<void>((r) => {
            unblock = r;
          });
        else now += ms;
      },
    },
  );
  const recipe: Recipe = {
    version: 2,
    name: 'Effect then steady',
    steps: [
      { id: 'effect', atMs: 0, durationMs: 100, action: effect },
      {
        id: 'steady',
        atMs: 100,
        durationMs: 1000,
        action: { type: 'lights', values: Array(8).fill(99) },
      },
    ],
  };
  const playing = runner.play(recipe);
  for (let i = 0; i < 80 && !unblock; i++) await Promise.resolve();
  assert.ok(unblock);
  await runner.cancel();
  unblock();
  await playing;
  assert.deepEqual(sent, [255, 20, 99]);
});

test('pending light cleanup is fenced by a newer light revision', async () => {
  let now = 0;
  let revision = 0;
  let release!: () => void;
  let entered!: () => void;
  const pending = new Promise<void>((r) => {
    entered = r;
  });
  const sent: number[] = [];
  const runner = new AutomationRunner(
    {
      armMotion() {},
      replaceSources: async () => {},
      stop: async () => {},
      lightState: () => Array(8).fill(20),
      lightRevision: () => revision,
      execute: async (command, access) => {
        if (command.data[2] === 20) {
          entered();
          await new Promise<void>((r) => {
            release = r;
          });
        }
        assertCommandCurrent(access?.current);
        sent.push(command.data[2]);
        revision++;
      },
    },
    () => {},
    {
      now: () => now,
      wait: async (ms) => {
        now += ms;
      },
    },
  );
  const playing = runner.play({
    version: 2,
    name: 'Cleanup race',
    steps: [{ id: 'effect', atMs: 0, durationMs: 100, action: effect }],
  });
  await pending;
  revision++;
  sent.push(99);
  release();
  await playing;
  assert.deepEqual(sent, [255, 99]);
});
