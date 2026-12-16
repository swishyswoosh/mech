import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { PatrolRunner } from '../../../app/session/PatrolRunner.ts';
import { AutomationRunner } from '../../../core/automation.ts';
import type { Recipe, RunSnapshot } from '../../../core/automation.ts';
import { DroidResponseError } from '../../../core/controller.ts';
import { assertCommandCurrent } from '../../../core/gates.ts';

const patrol = (): Recipe => ({
  version: 1,
  name: 'Patrol',
  steps: [
    { id: 'patrol', atMs: 0, durationMs: 300, repeat: 2, action: { type: 'animation', id: 30 } },
  ],
});

function fixture(t: TestContext) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  t.mock.method(performance, 'now', () => Date.now() - 1000);
  const states: RunSnapshot[] = [];
  const animations: number[] = [];
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let expired = 0;
  let stops = 0;
  let arms = 0;
  let leases = 0;
  let renewals = 0;
  let animationReply: Promise<void> | undefined;
  let failAnimation = false;
  let rejection: ((did: number, cid: number) => number) | undefined;
  const cleanup: number[] = [];
  const armDeadline = () => {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      expired++;
      stops++;
      void runner.cancel(false);
    }, 250);
  };
  const stop = async () => {
    stops++;
    await runner.cancel(false);
  };
  const runner = new PatrolRunner(
    (changed) =>
      new AutomationRunner(
        {
          replaceSources: () => new Promise<void>((resolve) => setTimeout(resolve, 320)),
          armMotion() {
            arms++;
          },
          stop,
          acquireSourceLease: async () => {
            leases++;
            armDeadline();
          },
          renewSourceLease: () => {
            renewals++;
            armDeadline();
          },
          releaseSourceLease: () => clearTimeout(watchdog),
          execute: async (command, access) => {
            assertCommandCurrent(access?.current);
            if (command.did === 23 && command.cid === 5) {
              animations.push(command.data[1]);
              if (animationReply) await animationReply;
              if (failAnimation) throw new Error('Animation rejected');
            } else {
              await new Promise<void>((resolve) => setTimeout(resolve, 40));
              cleanup.push(command.did * 256 + command.cid);
              const error = rejection?.(command.did, command.cid);
              if (error) throw new DroidResponseError({ ...command, flags: 1, seq: 1, error });
            }
          },
        },
        changed,
      ),
    stop,
    (state) => states.push(state),
  );
  const flush = async () => {
    for (let i = 0; i < 50; i++) await Promise.resolve();
  };
  const advance = async (ms: number) => {
    await flush();
    for (let elapsed = 0; elapsed < ms; elapsed += 10) {
      t.mock.timers.tick(Math.min(10, ms - elapsed));
      await flush();
    }
  };
  return {
    runner,
    states,
    animations,
    advance,
    flush,
    cleanup,
    rejectCleanup: (fn: (did: number, cid: number) => number) => {
      rejection = fn;
    },
    holdAnimation: (reply: Promise<void>) => {
      animationReply = reply;
    },
    rejectAnimation: () => {
      failAnimation = true;
    },
    counters: () => ({ expired, stops, arms, leases, renewals }),
  };
}

test('Patrol repeats after acknowledged cleanup without expiring or reporting completion between runs', async (t) => {
  const f = fixture(t);
  const running = f.runner.play(patrol());
  await f.advance(2000);
  await running;
  assert.deepEqual(f.animations, [30, 30]);
  assert.equal(f.counters().expired, 0);
  assert.equal(f.counters().stops, 0);
  assert.equal(f.states.filter((state) => state.status === 'completed').length, 1);
  assert.equal(f.states.at(-1)?.status, 'completed');
  assert.ok(!f.states.some((state) => state.status === 'cancelled' || state.status === 'failed'));
});

test('cancelling Patrol while startup is pending prevents every later animation', async (t) => {
  const f = fixture(t);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const running = f.runner.play(patrol(), () => pending);
  await f.runner.cancel();
  release();
  await f.advance(1000);
  await running;
  assert.deepEqual(f.animations, []);
  assert.equal(f.counters().leases, 0);
  assert.equal(f.counters().stops, 1);
  assert.equal(f.states.at(-1)?.status, 'cancelled');
});

test('cancelling Patrol during its stop barrier never acquires or arms a source', async (t) => {
  const f = fixture(t);
  const running = f.runner.play(patrol());
  await f.advance(100);
  await f.runner.cancel();
  await f.advance(1000);
  await running;
  assert.deepEqual(f.animations, []);
  assert.equal(f.counters().leases, 0);
  assert.equal(f.counters().arms, 0);
  assert.equal(f.states.at(-1)?.status, 'cancelled');
});

test('cancelling between Patrol repetitions prevents the next animation', async (t) => {
  const f = fixture(t);
  const running = f.runner.play(patrol());
  await f.advance(1000);
  await f.runner.cancel();
  await f.advance(1000);
  await running;
  assert.deepEqual(f.animations, [30]);
  assert.equal(f.counters().leases, 1);
  assert.equal(f.states.at(-1)?.status, 'cancelled');
});

test('a blocked animation response still expires at 250 ms and cannot start another repetition', async (t) => {
  const f = fixture(t);
  let release!: () => void;
  f.holdAnimation(
    new Promise<void>((resolve) => {
      release = resolve;
    }),
  );
  const running = f.runner.play(patrol());
  await f.advance(320);
  const renewals = f.counters().renewals;
  await f.advance(250);
  assert.equal(f.counters().expired, 1);
  assert.equal(f.counters().renewals, renewals);
  release();
  await f.advance(1500);
  await running;
  assert.deepEqual(f.animations, [30]);
  assert.equal(f.states.at(-1)?.status, 'cancelled');
});

test('an animation rejection remains a failure and stops subsequent Patrol repetitions', async (t) => {
  const f = fixture(t);
  f.rejectAnimation();
  const running = f.runner.play(patrol());
  await f.advance(1000);
  await running;
  assert.deepEqual(f.animations, [30]);
  assert.equal(f.states.at(-1)?.status, 'failed');
  assert.match(f.states.at(-1)?.error ?? '', /Animation rejected/);
});

test('Patrol tolerates absent optional modes and still confirms wheel cleanup between repetitions', async (t) => {
  const f = fixture(t);
  f.rejectCleanup((did, cid) => (did === 23 && [10, 45, 47].includes(cid) ? 2 : 0));
  const running = f.runner.play(patrol());
  await f.advance(2000);
  await running;
  assert.equal(f.states.at(-1)?.status, 'completed');
  assert.deepEqual(f.animations, [30, 30]);
  assert.equal(f.cleanup.filter((id) => id === 22 * 256 + 7).length, 2);
  assert.equal(f.counters().expired, 0);
});

for (const [did, cid, error] of [
  [22, 7, 2],
  [23, 41, 2],
  [23, 10, 4],
]) {
  test(`Patrol retains cleanup failure ${did}/${cid}/${error} and never repeats`, async (t) => {
    const f = fixture(t);
    f.rejectCleanup((d, c) => (d === did && c === cid ? error : 0));
    const running = f.runner.play(patrol());
    await f.advance(2000);
    await running;
    assert.equal(f.states.at(-1)?.status, 'failed');
    assert.deepEqual(f.animations, [30]);
    assert.ok(f.counters().stops > 0);
  });
}
