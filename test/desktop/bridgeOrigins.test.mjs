import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBridge } from '../../desktop/bridge.mjs';

test('custom controller origins replace defaults without admitting other websites', async () => {
  const bridge = createBridge(
    { listen: () => () => {}, send: () => assert.fail('Unexpected Bluetooth request') },
    {
      allowedOrigins: new Set(['http://127.0.0.1:6201', 'http://localhost:6202']),
    },
  );
  await new Promise((resolve) => bridge.server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${bridge.server.address().port}`;
  try {
    for (const origin of ['http://127.0.0.1:6201', 'http://localhost:6202']) {
      const response = await fetch(endpoint + '/status', { headers: { Origin: origin } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      const preflight = await fetch(endpoint + '/rpc', {
        method: 'OPTIONS',
        headers: { Origin: origin },
      });
      assert.equal(preflight.status, 204);
      assert.equal(
        (
          await fetch(endpoint + '/rpc?session=wrong', {
            method: 'POST',
            headers: { Origin: origin },
          })
        ).status,
        403,
      );
    }
    for (const origin of [
      'http://127.0.0.1:5173',
      'http://localhost:6203',
      'http://localhost.example.com:6201',
      'https://example.com',
      'null',
    ]) {
      const response = await fetch(endpoint + '/status', { headers: { Origin: origin } });
      assert.equal(response.status, 403);
      assert.equal(response.headers.get('access-control-allow-origin'), null);
    }
    assert.equal((await fetch(endpoint + '/status')).status, 403);
  } finally {
    await bridge.close();
  }
});
