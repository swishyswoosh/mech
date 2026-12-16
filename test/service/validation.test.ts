import test from 'node:test';
import assert from 'node:assert/strict';
import { operationBody, object } from '../../service/validation.ts';
import { HttpError } from '../../service/auth.ts';

test('operation validation retains defaults and rejects unvalidated policy values', () => {
  const body = { action: 'sound.play', parameters: { sound_id: 'sound:7' } };
  assert.deepEqual(operationBody(body).policy, {
    if_unavailable: 'skip',
    if_busy: 'skip',
    expires_in_ms: 5000,
    cooldown_ms: 0,
  });
  for (const policy of [
    { if_busy: 'queue' },
    { if_unavailable: false },
    { expires_in_ms: '5000' },
    { expires_in_ms: 99 },
    { cooldown_ms: -1 },
    { cooldown_ms: 1 },
  ]) {
    assert.throws(() => operationBody({ ...body, policy }), HttpError);
  }
  assert.equal(
    operationBody({
      ...body,
      policy: { expires_in_ms: 100, cooldown_ms: 3600000, cooldown_key: 'door' },
    }).policy.cooldown_key,
    'door',
  );
  assert.throws(() => object([]), HttpError);
  assert.throws(() => operationBody({ ...body, extra: true }), HttpError);
});
