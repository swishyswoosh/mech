import test from 'node:test';
import assert from 'node:assert/strict';
import { LightUpdates } from '../../../app/library/LightUpdates.ts';
import type { Command } from '../../../core/index.ts';

const turn = () => new Promise((resolve) => setImmediate(resolve));
function fixture() {
  const packets: number[][] = [];
  const errors: unknown[] = [];
  let finish!: () => void;
  let ready = true;
  const barrier = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const updates = new LightUpdates(
    async (command: Command) => {
      packets.push([...command.data]);
      if (packets.length === 1) await barrier;
    },
    () => ready,
    (error) => errors.push(error),
  );
  return {
    updates,
    packets,
    errors,
    finish,
    setReady(value: boolean) {
      ready = value;
    },
  };
}
const channels = (...indices: number[]) => Array.from({ length: 8 }, (_, i) => indices.includes(i));

test('light edits send immediately and merge the newest values per pending channel', async () => {
  const f = fixture();
  f.updates.set([10, 20, 30, 0, 0, 0, 0, 0], channels(0, 1, 2));
  assert.deepEqual(f.packets, [[0, 7, 10, 20, 30]]);
  f.updates.set([90, 20, 30, 0, 0, 0, 0, 0], channels(0));
  f.updates.set([0, 0, 0, 40, 50, 60, 0, 0], channels(3, 4, 5));
  f.updates.set([100, 20, 30, 0, 0, 0, 0, 0], channels(0));
  assert.equal(f.packets.length, 1);
  f.finish();
  await turn();
  assert.deepEqual(f.packets, [
    [0, 7, 10, 20, 30],
    [0, 113, 100, 40, 50, 60],
  ]);
});
test('canceling light edits prevents a delayed reply from sending stale values', async () => {
  const f = fixture();
  f.updates.set([1, 0, 0, 0, 0, 0, 0, 0], channels(0));
  f.updates.set([2, 0, 0, 0, 0, 0, 0, 0], channels(0));
  f.updates.cancel();
  f.finish();
  await turn();
  assert.deepEqual(f.packets, [[0, 1, 1]]);
});
test('a new light gesture after cancellation can send once the old write settles', async () => {
  const f = fixture();
  f.updates.set([1, 0, 0, 0, 0, 0, 0, 0], channels(0));
  f.updates.cancel();
  f.updates.set([0, 0, 0, 0, 0, 0, 0, 75], channels(7));
  f.finish();
  await turn();
  assert.deepEqual(f.packets, [
    [0, 1, 1],
    [0, 128, 75],
  ]);
});
test('unavailable controls discard pending light changes without replay on recovery', async () => {
  const f = fixture();
  f.updates.set([1, 0, 0, 0, 0, 0, 0, 0], channels(0));
  f.updates.set([2, 0, 0, 0, 0, 0, 0, 0], channels(0));
  f.setReady(false);
  f.finish();
  await turn();
  f.setReady(true);
  f.updates.set([0, 0, 0, 0, 0, 0, 5, 0], channels(6));
  await turn();
  assert.deepEqual(f.packets, [
    [0, 1, 1],
    [0, 8, 5],
  ]);
});
test('failed light updates report once and discard their pending changes', async () => {
  const sent: number[][] = [];
  const errors: unknown[] = [];
  let reject!: (error: Error) => void;
  const barrier = new Promise<void>((_, no) => {
    reject = no;
  });
  const updates = new LightUpdates(
    async (command) => {
      sent.push([...command.data]);
      await barrier;
    },
    () => true,
    (error) => errors.push(error),
  );
  updates.set([1, 0, 0, 0, 0, 0, 0, 0], channels(0));
  updates.set([2, 0, 0, 0, 0, 0, 0, 0], channels(0));
  reject(Error('Light unavailable'));
  await turn();
  assert.deepEqual(sent, [[0, 1, 1]]);
  assert.equal(errors.length, 1);
});
