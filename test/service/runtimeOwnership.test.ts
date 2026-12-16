import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServiceRuntime } from '../../service/serviceRuntime.ts';
import type { Runtime } from '../../service/serviceRuntime.ts';
import { SessionStore } from '../../app/session/store.ts';
import { operationBody } from '../../service/validation.ts';

function fixture() {
  const calls: string[] = [];
  let finish: (() => void) | undefined;
  const grant = {
    id: 'owner',
    sha256: createHash('sha256').update('fixture-token').digest('hex'),
    scopes: ['read', 'operate', 'power', 'stop', 'admin'],
    droids: ['r2'],
  };
  const device: Runtime = {
    snapshot: () => new SessionStore({ state: 'ready', detail: '', packets: [] }).getSnapshot(),
    subscribe: () => () => calls.push('unsubscribe'),
    catalogs: () => ({ items: [] }),
    connect: async () => {},
    disconnect: async () => {},
    stop: async () => {
      calls.push('stop');
      finish?.();
      finish = undefined;
    },
    execute: async (action) => {
      calls.push(action);
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return { state: 'dispatched', confirmation: 'ack' };
    },
    busy: () => false,
    dispose: async () => {
      calls.push('dispose');
    },
  };
  const runtime = createServiceRuntime({
    database: ':memory:',
    tokens: [grant],
    origins: [],
    droids: [{ id: 'r2', name: 'R2', runtime: device }],
  });
  const start = (key: string, policy = {}) =>
    runtime.submitOperation(
      'r2',
      operationBody({ action: 'sound.play', parameters: { sound_id: 'sound:1' }, policy }),
      grant,
      key,
      performance.now(),
    ).operation;
  const close = async () => {
    await runtime.close();
    runtime.store.close();
  };
  return { runtime, grant, calls, start, close };
}
async function settled(runtime: ReturnType<typeof createServiceRuntime>, id: string) {
  for (let i = 0; i < 30; i++) {
    const operation = runtime.getOp(id)!;
    if (!['accepted', 'running'].includes(operation.state)) return operation;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  throw Error('Operation did not settle');
}

test('runtime retains idempotency and interrupts only the canceled active operation', async (t) => {
  const f = fixture();
  t.after(f.close);
  const first = f.start('first');
  assert.equal(f.start('first').operation_id, first.operation_id);
  assert.deepEqual(f.calls, ['sound.play']);
  const cancellation = await f.runtime.cancelOperation(
    f.runtime.getOp(first.operation_id)!,
    f.grant,
    'cancel',
  );
  assert.equal(cancellation.state, 'completed');
  assert.equal(cancellation.confirmation, 'ack');
  assert.equal((await settled(f.runtime, first.operation_id)).state, 'interrupted');
  const stopCount = f.calls.filter((call) => call === 'stop').length;
  const repeat = await f.runtime.cancelOperation(
    f.runtime.getOp(first.operation_id)!,
    f.grant,
    'cancel',
  );
  assert.equal(repeat.operation_id, cancellation.operation_id);
  assert.equal(f.calls.filter((call) => call === 'stop').length, stopCount);
});

test('runtime replacement stops the prior operation before admitting the next', async (t) => {
  const f = fixture();
  t.after(f.close);
  const first = f.start('first');
  const second = f.start('second', { if_busy: 'replace' });
  await settled(f.runtime, first.operation_id);
  for (let i = 0; i < 30 && f.calls.filter((c) => c === 'sound.play').length < 2; i++)
    await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(f.calls, ['sound.play', 'stop', 'sound.play']);
  f.runtime.heartbeat(f.grant, 'r2', 'client', () => true);
  await f.runtime.releaseClient(f.grant, 'r2', 'client');
  assert.equal((await settled(f.runtime, second.operation_id)).state, 'interrupted');
});

test('runtime STOP survives persistence failure and shutdown waits before disposing the device', async (t) => {
  const f = fixture();
  const first = f.start('first');
  t.mock.method(f.runtime.store, 'accept', () => {
    throw Error('disk unavailable');
  });
  const stop = f.runtime.submitOperation(
    'r2',
    operationBody({ action: 'activity.stop' }),
    f.grant,
    'stop',
    performance.now(),
  );
  assert.equal(stop.operation.durability, 'unavailable');
  assert.equal((await settled(f.runtime, stop.operation.operation_id)).state, 'completed');
  assert.equal((await settled(f.runtime, first.operation_id)).state, 'interrupted');
  await f.close();
  assert.equal(f.calls.at(-1), 'dispose');
  assert.ok(f.calls.indexOf('unsubscribe') < f.calls.lastIndexOf('stop'));
});
