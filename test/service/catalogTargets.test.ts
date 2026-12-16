import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../../service/catalogs.ts';

test('firmware animation catalogs exclude local light presets and dome controls', () => {
  const result = catalog('animations', { load: () => null, save: () => {} });
  assert.equal(result.items.length, 56);
  assert.ok(
    result.items.every((item) => item.id.startsWith('animation:') && item.firmware_id! >= 0),
  );
});
