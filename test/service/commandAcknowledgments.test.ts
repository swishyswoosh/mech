import test from 'node:test';
import assert from 'node:assert/strict';
import { createDroidRuntime } from '../../service/droidRuntime.ts';
import { DroidResponseError, encodePacket, PacketDecoder, UUIDS } from '../../core/index.ts';
import type { BleTransport, Packet } from '../../core/index.ts';
import { createHash } from 'node:crypto';
import { createService } from '../../service/server.ts';

function fixture(id: string) {
  let notify = (_bytes: Uint8Array) => {};
  let intercept: ((packet: Packet) => boolean) | undefined;
  let closes = 0;
  const decoder = new PacketDecoder();
  const reply = (packet: Packet, error = 0) =>
    notify(
      encodePacket({
        ...packet,
        flags: 1,
        error,
        data: packet.did === 17 ? Uint8Array.of(0, 7, 0, 0, 0, 101) : Uint8Array.of(1, 2),
      }),
    );
  const transport: BleTransport = {
    discover: async () =>
      Object.values(UUIDS).map((characteristic) => ({ service: 'fixture', characteristic })),
    read: async () => Uint8Array.of(0, 0, 0, 0, 2, 0, 0, 0),
    subscribe: async (ref, listener) => {
      if (ref.characteristic === UUIDS.api) notify = listener;
      return () => {};
    },
    write: async (ref, bytes) => {
      if (ref.characteristic !== UUIDS.api) return;
      for (const packet of decoder.push(bytes)) {
        if (packet.flags & 2 && !intercept?.(packet)) reply(packet);
      }
    },
    emergencyWrite: async () => {},
    disconnect: async () => {
      closes++;
    },
  };
  const runtime = createDroidRuntime({
    id,
    name: 'Fixture R2',
    factory: { open: async () => ({ transport, id, name: 'Fixture R2' }) },
    preferences: { load: () => null, save: () => {} },
  });
  return {
    runtime,
    reply,
    get closes() {
      return closes;
    },
    hold(did: number, cid: number) {
      return new Promise<Packet>((resolve) => {
        intercept = (packet) => {
          if (packet.did !== did || packet.cid !== cid) return false;
          intercept = undefined;
          resolve(packet);
          return true;
        };
      });
    },
  };
}

const cases = [
  { action: 'sound.play', parameters: { sound_id: 'sound:139' }, cid: 7 },
  {
    action: 'lights.apply',
    parameters: { settings: { front_dome_red: 17, readouts: 45 } },
    cid: 14,
  },
];

for (const { action, parameters, cid } of cases) {
  test(`${action} reports only its matching acknowledged command`, async (t) => {
    const f = fixture(t.name);
    t.after(() => f.runtime.dispose());
    await f.runtime.connect();
    await f.runtime.stop();
    const received = f.hold(26, cid);
    let settled = false;
    const operation = f.runtime.execute(action, parameters).finally(() => {
      settled = true;
    });
    const command = await received;
    f.reply({ ...command, seq: (command.seq + 1) % 256 });
    await new Promise(setImmediate);
    assert.equal(settled, false, 'an unrelated reply cannot confirm this operation');
    f.reply(command);
    assert.deepEqual(await operation, {
      state: 'dispatched',
      confirmation: 'ack',
      evidence: { did: 26, cid, sequence: command.seq },
    });
    if (cid === 14) assert.deepEqual([...command.data], [0, 9, 17, 45]);
    assert.equal(f.closes, 0);
    assert.equal(f.runtime.snapshot().safety.motionArmed, false);
  });

  test(`${action} rejects a failed acknowledgment`, async (t) => {
    const f = fixture(t.name);
    t.after(() => f.runtime.dispose());
    await f.runtime.connect();
    await f.runtime.stop();
    const received = f.hold(26, cid);
    const rejected = assert.rejects(
      f.runtime.execute(action, parameters),
      (error: unknown) =>
        error instanceof DroidResponseError &&
        error.packet.did === 26 &&
        error.packet.cid === cid &&
        error.packet.error === 2,
    );
    f.reply(await received, 2);
    await rejected;
    assert.equal(f.closes, 0);
  });
}

test('HTTP sound and light operations retain matching acknowledgment evidence', async (t) => {
  const f = fixture('r2');
  const service = createService({
    database: ':memory:',
    origins: [],
    tokens: [
      {
        id: 'fixture',
        sha256: createHash('sha256').update('fixture-token').digest('hex'),
        scopes: ['read', 'operate', 'power', 'stop'],
        droids: ['r2'],
      },
    ],
    droids: [{ id: 'r2', name: 'Fixture R2', runtime: f.runtime }],
  });
  t.after(() => service.close());
  await new Promise<void>((resolve) => service.server.listen(0, '127.0.0.1', resolve));
  const address = service.server.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/api/v1`;
  let key = 0;
  const request = async (path: string, body?: unknown) => {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer fixture-token',
        'Content-Type': 'application/json',
        'Idempotency-Key': String(++key),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.ok(response.ok, `${response.status}: ${path}`);
    return response.json();
  };
  const start = (action: string, parameters: unknown = {}) =>
    request('/droids/r2/operations', { action, parameters });
  const terminal = async (id: string) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const operation = await request('/operations/' + id);
      if (!['accepted', 'running'].includes(operation.state)) return operation;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw Error('Service operation did not settle');
  };
  assert.equal(
    (await terminal((await start('connection.connect')).operation_id)).state,
    'completed',
  );
  assert.equal((await terminal((await start('activity.stop')).operation_id)).state, 'completed');

  for (const { action, parameters, cid } of cases) {
    const received = f.hold(26, cid);
    const accepted = await start(action, parameters);
    const command = await received;
    assert.equal((await request('/operations/' + accepted.operation_id)).state, 'running');
    f.reply(command);
    const result = await terminal(accepted.operation_id);
    assert.equal(result.state, 'dispatched');
    assert.equal(result.confirmation, 'ack');
    assert.deepEqual(result.evidence, { did: 26, cid, sequence: command.seq });
    assert.equal((await terminal((await start('activity.stop')).operation_id)).state, 'completed');
  }
  const received = f.hold(26, 14);
  const rejected = await start('lights.apply', cases[1].parameters);
  f.reply(await received, 2);
  const failure = await terminal(rejected.operation_id);
  assert.equal(failure.state, 'failed');
  assert.notEqual(failure.confirmation, 'ack');
  assert.equal(f.closes, 0);
});
