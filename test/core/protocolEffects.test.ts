import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recipeTimeline, protocolEvents, actionCommand } from '../../core/automation.ts';
import { panicProtocol } from '../../core/panic.ts';
test('Panic has one scream, a three-second forward step, alternating dome and lights through 3S', () => {
  const p = panicProtocol(2000);
  const t = recipeTimeline(p);
  const events = protocolEvents(t);
  assert.equal(t.filter((s) => s.action.type === 'audio').length, 1);
  assert.equal(t.find((s) => s.action.type === 'forward')!.durationMs, 3000);
  assert.equal(Math.max(...events.map((e) => e.at)), 6000);
  assert.deepEqual(
    events.filter((e) => e.start && e.step.action.type === 'dome-oscillate').map((e) => e.at),
    [0, 750, 1500],
  );
  assert.equal(
    events.filter((e) => e.start && e.step.action.type === 'light-effect').at(-1)?.at,
    5900,
  );
  assert.deepEqual(
    [...actionCommand(t.find((s) => s.action.type === 'forward')!.action)!.data],
    [64, 64, 0],
  );
});
test('Panic rejects unknown or incompatible sound durations instead of guessing', () => {
  for (const s of [0, 999, NaN, Infinity, 200001]) assert.throws(() => panicProtocol(s));
});
test('oscillating dome and light effects retain resource conflict validation', () => {
  const p = panicProtocol(2000);
  p.steps.push({
    id: 'conflict',
    atMs: 500,
    durationMs: 1000,
    action: { type: 'head', degrees: 0 },
  });
  assert.throws(() => recipeTimeline(p), /overlap/);
});

test('runner executes one scream, stops forward at 3s, restores lights at 3S, and skips wheels in Park', async () => {
  const { AutomationRunner } = await import('../../core/automation.ts');
  for (const parked of [false, true]) {
    let now = 0;
    const sent: Array<{ at: number; did: number; cid: number; data: number[] }> = [];
    const runner = new AutomationRunner(
      {
        parked,
        armMotion() {},
        replaceSources: async () => {},
        stop: async () => {},
        lightState: () => [1, 2, 3, 4, 5, 6, 7, 8],
        execute: async (c) => {
          sent.push({ at: now, did: c.did, cid: c.cid, data: [...c.data] });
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
    await runner.play(panicProtocol(2000));
    assert.equal(now, 6000);
    assert.equal(sent.filter((c) => c.did === 26 && c.cid === 7).length, 1);
    assert.deepEqual(
      sent.filter((c) => c.did === 23 && c.cid === 15).map((c) => c.at),
      [0, 750, 1500],
    );
    const wheels = sent.filter((c) => c.did === 22);
    if (parked) assert.deepEqual(wheels, []);
    else {
      assert.equal(wheels.at(-1)?.at, 3000);
      assert.deepEqual(wheels.at(-1)?.data, [0, 0, 0]);
    }
    assert.deepEqual(sent.at(-1), {
      at: 6000,
      did: 26,
      cid: 14,
      data: [0, 255, 1, 2, 3, 7, 4, 5, 6, 8],
    });
  }
});
test('explicit protocol cancel stops motion first then restores affected lights', async () => {
  const { AutomationRunner } = await import('../../core/automation.ts');
  const calls: string[] = [];
  let unblock!: () => void;
  const runner = new AutomationRunner(
    {
      armMotion() {},
      replaceSources: async () => {},
      stop: async () => {
        calls.push('stop');
      },
      lightState: () => [9, 8, 7, 6, 5, 4, 3, 2],
      execute: async (c) => {
        calls.push(`${c.did}/${c.cid}:${[...c.data]}`);
      },
    },
    () => {},
    {
      now: () => 0,
      wait: (ms) =>
        ms
          ? new Promise<void>((r) => {
              unblock = r;
            })
          : Promise.resolve(),
    },
  );
  const playing = runner.play(panicProtocol(2000));
  for (let i = 0; i < 60 && !unblock; i++) await Promise.resolve();
  await runner.cancel();
  unblock?.();
  await playing;
  assert.equal(calls.at(-2), 'stop');
  assert.equal(calls.at(-1), '26/14:0,255,9,8,7,3,6,5,4,2');
});

test('version 1 acknowledgment waits open before commands at the same timeline time', async () => {
  const { AutomationRunner } = await import('../../core/automation.ts');
  let now = 0;
  let listener:
    ((event: import('../../core/telemetryEvents.ts').TelemetryEvent) => void) | undefined;
  const states: import('../../core/automation.ts').RunSnapshot[] = [];
  const runner = new AutomationRunner(
    {
      armMotion() {},
      replaceSources: async () => {},
      stop: async () => {},
      subscribeEvents: (next) => {
        listener = next;
        return () => {
          listener = undefined;
        };
      },
      execute: async (command) => {
        listener?.({
          id: 1,
          type: 'command',
          phase: 'acknowledged',
          did: command.did,
          cid: command.cid,
          data: [...command.data],
          at: Date.now(),
        });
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
    name: 'Dome acknowledgment',
    steps: [
      { id: 'dome', atMs: 0, durationMs: 100, action: { type: 'head', degrees: 5 } },
      {
        id: 'ack',
        atMs: 0,
        durationMs: 50,
        action: {
          type: 'wait-event',
          event: { type: 'command-acknowledged', did: 23, cid: 15 },
          onTimeout: 'fail-run',
        },
      },
    ],
  });
  assert.equal(states.at(-1)?.status, 'completed');
  assert.ok(states.some((state) => state.step?.includes('event matched')));
});
