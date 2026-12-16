import test from 'node:test';
import assert from 'node:assert/strict';
import { searchLibrary, loadFavorites } from '../../../app/library/catalog.ts';
import { DEFAULT_LIGHT_EFFECT } from '../../../core/lightEffects.ts';

const browse = (category: string, extra = {}) =>
  searchLibrary({
    kind: 'animations',
    category,
    query: '',
    favorites: [],
    favoritesOnly: false,
    ...extra,
  });

test('Animations Lights includes the existing presets alongside Rainbow', () => {
  assert.deepEqual(
    browse('Lights').map((item) => item.name),
    ['Alert', 'Idle', 'Off', 'Party', 'Rainbow'],
  );
});

test('Animations Sounds contains only distinct pinned sounds', () => {
  const sounds = browse('Sounds', {
    pinnedSounds: ['sound:139', 'animation:21', null, 'sound:139', 'sound:232'],
  });
  assert.deepEqual(
    sounds.map((item) => item.name),
    ['Hey 1', 'Scream'],
  );
  assert.deepEqual(
    sounds.map((item) => item.key),
    ['sound:139', 'sound:232'],
  );
  assert.deepEqual(browse('Sounds'), []);
});

test('saved light presets retain their channels and effect without mutating saved data', () => {
  const preset = {
    id: 'custom',
    name: 'Soft pulse',
    values: [40, 60, 80, 1, 2, 3, 4, 5],
    selected: [true, true, true, false, false, false, false, false],
    effect: { ...DEFAULT_LIGHT_EFFECT, mode: 'pulse' as const, periodMs: 800 },
  };
  const choices = browse('Lights', { lightPresets: [preset] });
  const saved = choices.find((item) => item.name === 'Soft pulse')!;
  assert.ok(saved);
  assert.deepEqual(saved.lightPreset, preset);
  assert.notEqual(saved.lightPreset?.values, preset.values);
  assert.deepEqual(loadFavorites(JSON.stringify([saved.key]), [saved.key]), [saved.key]);
  assert.deepEqual(loadFavorites(JSON.stringify([saved.key])), []);
});

test('Animations Dome offers an adjustable position and sweep', () => {
  assert.deepEqual(
    browse('Dome').map((item) => item.name),
    ['Dome angle', 'Dome sweep'],
  );
});
