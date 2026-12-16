import { test } from 'node:test';
import assert from 'node:assert/strict';
import { R2Controller, UUIDS } from '../../core/controller.ts';
import type { BleTransport } from '../../core/controller.ts';
import { commands } from '../../core/commands.ts';
import { PacketDecoder, encodePacket } from '../../core/protocol.ts';
import type { Packet } from '../../core/protocol.ts';
import { DroidSession } from '../../app/session/DroidSession.ts';
import { LightEffectPlayer } from '../../app/library/LightEffectPlayer.ts';
import { DEFAULT_LIGHT_EFFECT } from '../../core/lightEffects.ts';
import type { SessionHooks } from '../../app/session/types.ts';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
async function fixture(hooks: SessionHooks = {}) {
  const decoder = new PacketDecoder();
  const sent: Packet[] = [];
  const errors: Error[] = [];
  let notify: (bytes: Uint8Array) => void = () => {};
  let hold: ((packet: Packet) => Promise<void>) | undefined;
  const transport: BleTransport = {
    discover: async () =>
      Object.values(UUIDS).map((characteristic) => ({ service: 'test', characteristic })),
    read: async () => Uint8Array.of(0, 0, 0, 0, 2, 0, 0, 0),
    subscribe: async (ref, listener) => {
      if (ref.characteristic === UUIDS.api) notify = listener;
      return () => {};
    },
    disconnect: async () => {},
    write: async (ref, bytes) => {
      if (ref.characteristic !== UUIDS.api) return;
      for (const packet of decoder.push(bytes)) {
        sent.push(packet);
        await hold?.(packet);
        notify(encodePacket({ ...packet, flags: 1, error: 0, data: new Uint8Array() }));
      }
    },
  };
  const controller = new R2Controller(transport, { onError: (error) => errors.push(error) });
  await controller.initialize();
  await controller.replaceSources();
  sent.length = 0;
  class TestSession extends DroidSession {
    attach() {
      this.controller = controller;
      this.publish({ state: 'ready' });
    }
  }
  const session = new TestSession({
    preferences: { load: () => null, save: () => {} },
    factory: { open: async () => ({ transport }) },
    hooks,
  });
  session.attach();
  return {
    controller,
    session,
    sent,
    errors,
    hold: (next: typeof hold) => {
      hold = next;
    },
  };
}

test('expired command behind a pending response never transmits or fails the controller', async () => {
  const f = await fixture();
  const entered = deferred();
  const release = deferred();
  let current = true;
  f.hold(async (packet) => {
    if (packet.did === 16) {
      entered.resolve();
      await release.promise;
    }
  });
  const first = f.controller.command(commands.ping());
  await entered.promise;
  const expired = f.controller.command(commands.leds(1, [255]), { current: () => current });
  const rejected = assert.rejects(expired, /expired|cancelled/i);
  current = false;
  release.resolve();
  await first;
  await rejected;
  assert.equal(
    f.sent.some((packet) => packet.did === 26 && packet.cid === 14),
    false,
  );
  assert.equal(f.controller.state, 'ready');
  assert.deepEqual(f.errors, []);
  await f.controller.command(commands.leds(1, [42]));
  assert.equal(f.sent.at(-1)?.data[2], 42);
});

test('session checks expiry after an asynchronous native preparation hook', async () => {
  const entered = deferred();
  const release = deferred();
  let current = true;
  const f = await fixture({
    beforeExecute: async () => {
      entered.resolve();
      await release.promise;
    },
  });
  const expired = f.session.executeManual(commands.leds(1, [255]), { current: () => current });
  const rejected = assert.rejects(expired, /expired|cancelled/i);
  await entered.promise;
  current = false;
  release.resolve();
  await rejected;
  assert.deepEqual(f.sent, []);
  assert.equal(f.controller.state, 'ready');
  assert.deepEqual(f.errors, []);
});

test('expiry during source replacement finishes STOP but does not transmit or fail the new command', async () => {
  const f = await fixture();
  const entered = deferred();
  const release = deferred();
  let current = true;
  f.controller.armMotion();
  await f.controller.command(commands.animation(1));
  f.sent.length = 0;
  f.hold(async (packet) => {
    if (packet.did === 23 && packet.cid === 43) {
      entered.resolve();
      await release.promise;
    }
  });
  const expired = f.controller.command(commands.leds(1, [255]), {
    replace: true,
    current: () => current,
  });
  const rejected = assert.rejects(expired, /expired|cancelled/i);
  await entered.promise;
  current = false;
  release.resolve();
  await rejected;
  assert.equal(
    f.sent.some((packet) => packet.did === 22 && packet.data.every((value) => value === 0)),
    true,
    'wheel STOP still completes',
  );
  assert.equal(
    f.sent.some((packet) => packet.did === 26 && packet.cid === 14),
    false,
  );
  assert.equal(f.controller.state, 'ready');
  assert.deepEqual(f.errors, []);
  await f.controller.command(commands.leds(1, [42]));
  assert.equal(f.sent.at(-1)?.data[2], 42);
});

test('session execution hook cannot transmit after the command expires', async () => {
  const entered = deferred();
  const release = deferred();
  let current = true;
  const f = await fixture({
    execute: async (_command, send) => {
      entered.resolve();
      await release.promise;
      return send();
    },
  });
  const expired = f.session.executeManual(commands.leds(1, [255]), { current: () => current });
  const rejected = assert.rejects(expired, /expired|cancelled/i);
  await entered.promise;
  current = false;
  release.resolve();
  await rejected;
  assert.deepEqual(f.sent, []);
  assert.equal(f.controller.state, 'ready');
  assert.deepEqual(f.errors, []);
});

test('finite light effect fallback preserves its deadline through the controller queue', async (t) => {
  const f = await fixture();
  const entered = deferred();
  const release = deferred();
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  f.hold(async (packet) => {
    if (packet.did === 16) {
      entered.resolve();
      await release.promise;
    }
  });
  const first = f.controller.command(commands.ping());
  await entered.promise;
  const player = new LightEffectPlayer(
    f.session,
    () => {},
    () => {},
  );
  const playing = player.start(Array(8).fill(255), Array(8).fill(true), {
    ...DEFAULT_LIGHT_EFFECT,
    mode: 'flash',
    durationMs: 20,
  });
  await new Promise<void>((resolve) => setImmediate(resolve));
  now = 30;
  release.resolve();
  await first;
  await playing;
  const leds = f.sent.filter((packet) => packet.did === 26 && packet.cid === 14);
  assert.equal(
    leds.some((packet) => packet.data.slice(2).some((value) => value === 255)),
    false,
  );
  assert.equal(leds.length, 1, 'only baseline restoration is transmitted');
  assert.equal(f.controller.state, 'ready');
  assert.deepEqual(f.errors, []);
});
