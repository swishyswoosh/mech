import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RemoteSession } from '../../web/remoteSession.ts';
import { SessionStore } from '../../app/session/store.ts';
import { commands } from '../../core/commands.ts';
import { CommandExpiredError } from '../../core/gates.ts';

test('remote Protocol drops expired admission after open or challenge without releasing mixed motion', async (t) => {
  for (const delayed of ['open', 'challenge']) {
    let current = true;
    let release!: () => void;
    let entered!: () => void;
    let hold = false;
    const gate = new Promise<void>((r) => {
      entered = r;
    });
    const requests: Array<{ path: string; body: any }> = [];
    const state = () => ({
      droid_id: 'r2',
      capabilities: { motion: true },
      session: new SessionStore({ state: 'ready', detail: '', packets: [] }).getSnapshot(),
    });
    const port = new RemoteSession({
      base: 'https://fixture/api/v1/',
      clientId: 'test',
      fetch: async (url, options) => {
        const path = String(url);
        const body = options?.body ? JSON.parse(String(options.body)) : {};
        requests.push({ path, body });
        let value: unknown = {};
        if (path.endsWith('/preferences')) value = { revision: 0, values: {} };
        else if (path.includes('/catalogs/')) value = { items: [] };
        else if (path.endsWith('/operations')) value = { operation_id: 'op', state: 'completed' };
        else if (path.endsWith('/motion/open')) value = { lease_id: 'lease', token: 'open-token' };
        else if (path.endsWith('/motion/challenge')) value = { token: 'challenge-token' };
        else if (path.endsWith('/motion/command'))
          value = { state: 'dispatched', confirmation: body.action === 'renew' ? 'none' : 'ack' };
        else if (path.endsWith('/motion/release')) value = { state: 'completed' };
        else if (path.endsWith('/r2')) value = state();
        if (hold && path.endsWith(`/motion/${delayed}`)) {
          entered();
          await new Promise<void>((r) => {
            release = r;
          });
        }
        return new Response(JSON.stringify(value));
      },
    });
    t.after(() => port.dispose());
    await port.selectDroid('r2');
    await port.requestLocalStart('automation');
    if (delayed === 'challenge') await port.execute(commands.head(30));
    hold = true;
    const pending = port.execute(commands.leds(1, [255]), { current: () => current });
    const rejected = assert.rejects(pending, CommandExpiredError);
    await gate;
    current = false;
    release();
    await rejected;
    hold = false;
    assert.equal(
      requests.some((r) => r.path.endsWith('/motion/release')),
      false,
    );
    assert.equal(
      requests.some((r) => r.body.parameters?.action === 'lights.apply'),
      false,
    );
    await port.execute(commands.leds(1, [42]), { current: () => true });
    const light = requests.filter((r) => r.body.parameters?.action === 'lights.apply');
    assert.equal(light.length, 1);
    assert.equal(light[0].body.parameters.parameters.settings.front_dome_red, 42);
    await port.stop();
    port.dispose();
  }
});

test('explicit connect acquires visibility admission while offline polling stays stopped', async (t) => {
  const requests: string[] = [];
  const port = new RemoteSession({
    base: 'https://fixture/api/v1/',
    clientId: 'test',
    fetch: async (url) => {
      const path = String(url);
      requests.push(path);
      const value = path.endsWith('/preferences')
        ? { revision: 0, values: {} }
        : path.includes('/catalogs/')
          ? { items: [] }
          : path.endsWith('/operations')
            ? { operation_id: 'op', state: 'completed' }
            : path.endsWith('/r2')
              ? {
                  droid_id: 'r2',
                  session: new SessionStore({
                    state: 'disconnected',
                    detail: '',
                    packets: [],
                  }).getSnapshot(),
                }
              : {};
      return new Response(JSON.stringify(value));
    },
  });
  t.after(() => port.dispose());
  await port.selectDroid('r2');
  assert.equal(
    requests.some((p) => p.endsWith('/heartbeat')),
    false,
  );
  await port.connect([]);
  const heartbeat = requests.findIndex((p) => p.endsWith('/heartbeat'));
  assert.ok(heartbeat >= 0);
  assert.ok(heartbeat < requests.findIndex((p) => p.endsWith('/operations')));
});
