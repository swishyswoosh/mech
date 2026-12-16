import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutomationRunner } from '../../core/automation.ts';
import type { RunSnapshot } from '../../core/automation.ts';

test('an animation starts after acknowledged preparation without a second stop barrier', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  t.mock.method(performance, 'now', () => Date.now() - 1000);
  const sent: number[] = [];
  const states: RunSnapshot[] = [];
  const flush = async () => {
    for (let i = 0; i < 40; i++) await Promise.resolve();
  };
  const runner = new AutomationRunner(
    {
      replaceSources: () => new Promise<void>((resolve) => setTimeout(resolve, 300)),
      armMotion() {},
      stop: async () => {},
      execute: async (command) => {
        if (command.did === 23 && command.cid === 5) sent.push(command.data[1]);
      },
    },
    (state) => states.push(state),
  );
  const playing = runner.play({
    version: 1,
    name: 'Patrol',
    steps: [{ id: 'patrol', atMs: 0, durationMs: 1000, action: { type: 'animation', id: 30 } }],
  });
  try {
    await flush();
    t.mock.timers.tick(300);
    await flush();
    assert.deepEqual(sent, [30]);
    assert.equal(states.at(-1)?.status, 'running');
  } finally {
    await runner.cancel(false);
    t.mock.timers.tick(1000);
    await flush();
    await playing;
  }
});

test('animation preparation still replaces an earlier retained dome owner', async () => {
  let now = 0;
  let replacements = 0;
  const sent: number[] = [];
  const states: RunSnapshot[] = [];
  const runner = new AutomationRunner(
    {
      replaceSources: async () => {
        replacements++;
      },
      armMotion() {},
      stop: async () => {},
      execute: async (command) => {
        sent.push(command.cid);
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
    version: 1,
    name: 'Dome then animation',
    steps: [
      { id: 'dome', atMs: 0, durationMs: 100, action: { type: 'head', degrees: 20 } },
      { id: 'animation', atMs: 100, durationMs: 100, action: { type: 'animation', id: 30 } },
    ],
  });
  assert.equal(replacements, 2);
  assert.ok(sent.includes(15) && sent.includes(5));
  assert.equal(states.at(-1)?.status, 'completed');
});
