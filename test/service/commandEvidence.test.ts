import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandEvidence } from '../../service/commandEvidence.ts';
test('service evidence requires a successful response packet', () => {
  const packet = { did: 26, cid: 7, seq: 8, flags: 1, error: 0, data: new Uint8Array() };
  assert.deepEqual(commandEvidence(packet), { did: 26, cid: 7, sequence: 8 });
  for (const value of [
    undefined,
    null,
    { state: 'completed' },
    { ...packet, flags: 0 },
    { ...packet, error: 3 },
    { ...packet, seq: NaN },
  ])
    assert.throws(() => commandEvidence(value), /acknowledgment/);
});
