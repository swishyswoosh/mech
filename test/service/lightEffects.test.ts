import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, lightCommand } from '../../service/catalogs.ts';
import { DEFAULT_LIGHT_EFFECT } from '../../core/lightEffects.ts';

const savedPreset = (mode: 'steady' | 'pulse' | 'flash') => ({
  id: `saved-${mode}`,
  name: mode,
  values: Array(8).fill(100),
  selected: Array(8).fill(true),
  effect: { ...DEFAULT_LIGHT_EFFECT, mode },
});
const preferences = (presets: unknown[], version = 2) => ({
  load: (key: string) => (key === 'lightPresets.v1' ? JSON.stringify({ version, presets }) : null),
  save: () => {},
});

test('service marks animated presets unavailable and rejects direct execution', () => {
  const prefs = preferences([savedPreset('pulse'), savedPreset('flash'), savedPreset('steady')]);
  const items = catalog('light_presets', prefs).items;
  for (const mode of ['pulse', 'flash']) {
    const item = items.find((p) => p.id === `saved-${mode}`)!;
    assert.equal(item.available, false);
    assert.match(item.reason!, /controller panel/);
    assert.throws(() => lightCommand({ preset_id: item.id }, prefs), /controller panel/);
  }
  assert.equal(items.find((p) => p.id === 'saved-steady')!.available, true);
  assert.deepEqual(
    [...lightCommand({ preset_id: 'saved-steady' }, prefs).data],
    [0, 255, ...Array(8).fill(100)],
  );
  assert.equal(items.find((p) => p.id === 'preset-idle')!.available, true);
});

test('service keeps version 1 light presets available as steady values', () => {
  const { effect, ...legacy } = savedPreset('steady');
  const prefs = preferences([legacy], 1);
  assert.equal(
    catalog('light_presets', prefs).items.find((p) => p.id === legacy.id)!.available,
    true,
  );
  assert.deepEqual(
    [...lightCommand({ preset_id: legacy.id }, prefs).data],
    [0, 255, ...Array(8).fill(100)],
  );
});
