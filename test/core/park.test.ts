import test from 'node:test';
import assert from 'node:assert/strict';
import { AutomationRunner } from '../../core/automation.ts';
import { commands } from '../../core/commands.ts';
import { blockedInPark } from '../../core/park.ts';

test('Park blocks wheel and opaque motion programs but admits dome, stance, lights, sound and stops', () => {
  for (const c of [commands.drive(30, 90), commands.tank(20, 0), commands.animation(7)])
    assert.equal(blockedInPark(c), true);
  for (const c of [
    commands.tank(0, 0),
    commands.head(50),
    commands.legAction(2),
    commands.leds(255, [1, 2, 3, 4, 5, 6, 7, 8]),
    commands.audio(1609),
  ])
    assert.equal(blockedInPark(c), false);
});

test('parked protocols skip wheel cues and still run parallel audio and dome with their timing', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  t.mock.method(performance, 'now', () => Date.now() - 100000);
  const sent: any[] = [];
  const states: string[] = [];
  const runner = new AutomationRunner(
    {
      parked: true,
      execute: async (c) => {
        sent.push(c);
      },
      armMotion() {},
      stop: async () => {},
      replaceSources: async () => {},
    },
    (s) => states.push(s.status),
  );
  const work = runner.play({
    version: 1,
    name: 'Park test',
    steps: [
      { id: 'drive', atMs: 0, durationMs: 200, action: { type: 'drive', speed: 30, heading: 90 } },
      { id: 'sound', atMs: 0, durationMs: 200, action: { type: 'audio', sector: 1609 } },
      { id: 'dome', atMs: 0, durationMs: 200, action: { type: 'head', degrees: 30 } },
    ],
  });
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 30; i++) await Promise.resolve();
    t.mock.timers.tick(50);
  }
  await work;
  assert.ok(!sent.some((c) => c.did === 22), 'no wheel command, including repeated demands');
  assert.ok(sent.some((c) => c.did === 26 && c.cid === 7));
  assert.ok(sent.some((c) => c.did === 23 && c.cid === 15));
  assert.equal(states.at(-1), 'completed');
});
