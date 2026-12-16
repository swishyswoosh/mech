import type { SessionConnectionState } from '../../../app/session/types.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RemoteSession } from '../../../web/remoteSession.ts';
import { SessionStore } from '../../../app/session/store.ts';
test('a disconnected remote droid has no heartbeat polling; a connection restores it', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const requests: string[] = [];
  let state: SessionConnectionState = 'disconnected';
  const port = new RemoteSession({
    base: 'http://fixture/api/',
    clientId: 'demo',
    subscribeChanges: () => () => {},
    fetch: async (input) => {
      const path = String(input);
      requests.push(path);
      const value = path.endsWith('/preferences')
        ? { revision: 0, values: {} }
        : path.includes('/catalogs/')
          ? { items: [] }
          : {
              droid_id: 'test',
              name: 'Test',
              session: new SessionStore({ state, detail: '', packets: [] }).getSnapshot(),
            };
      return new Response(JSON.stringify(value));
    },
  });
  t.after(() => port.dispose());
  await port.selectDroid('test');
  port.start();
  requests.length = 0;
  t.mock.timers.tick(4000);
  assert.equal(requests.length, 0);
  state = 'ready';
  await port.refresh();
  assert.ok(requests.some((p) => p.endsWith('/ui/heartbeat')));
});
test('offline focus changes do not issue release, refresh or shared-state requests', async (t) => {
  const requests: string[] = [];
  const port = new RemoteSession({
    base: 'http://fixture/api/',
    clientId: 'demo',
    fetch: async (input) => {
      const path = String(input);
      requests.push(path);
      return new Response(
        JSON.stringify(
          path.endsWith('/preferences')
            ? { revision: 0, values: {} }
            : path.includes('/catalogs/')
              ? { items: [] }
              : {
                  droid_id: 'test',
                  session: new SessionStore({
                    state: 'disconnected',
                    detail: '',
                    packets: [],
                  }).getSnapshot(),
                },
        ),
      );
    },
  });
  t.after(() => port.dispose());
  await port.selectDroid('test');
  port.start();
  requests.length = 0;
  port.handleWindowBlur(true);
  await port.handleWindowFocus();
  assert.equal(requests.length, 0);
});
