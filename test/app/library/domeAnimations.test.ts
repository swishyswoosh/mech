import test from 'node:test';
import assert from 'node:assert/strict';
import {
  domeRecipe,
  readDomeDraft,
  DEFAULT_DOME_DRAFT,
} from '../../../app/library/domeAnimations.ts';
import { protocolEvents, recipeTimeline, actionCommand } from '../../../core/automation.ts';
import { DemoPreferences } from '../../../app/session/DemoPreferences.ts';

test('a bounded dome sweep alternates the chosen angles at the chosen interval', () => {
  const recipe = domeRecipe('sweep', {
    ...DEFAULT_DOME_DRAFT,
    from: '-30',
    to: '70',
    eachWay: '0.5',
    duration: '2',
  });
  const commands = protocolEvents(recipeTimeline(recipe))
    .filter((event) => event.start)
    .map((event) => actionCommand(event.step.action, event.at));
  assert.deepEqual(
    commands.map((command) => new DataView(command!.data.buffer).getFloat32(0, false)),
    [-30, 70, -30, 70],
  );
  assert.ok(commands.every((command) => command!.did === 23 && command!.cid === 15));
  assert.equal(recipe.steps[0].durationMs, 2000);
});

test('dome position and sweep reject incomplete or unsafe settings before playback', () => {
  assert.equal(
    domeRecipe('angle', { ...DEFAULT_DOME_DRAFT, angle: '-90' }).steps[0].action.type,
    'head',
  );
  for (const change of [
    { from: '' },
    { to: '181' },
    { eachWay: '0.1' },
    { duration: '0' },
    { duration: '61' },
  ])
    assert.throws(() => domeRecipe('sweep', { ...DEFAULT_DOME_DRAFT, ...change }));
  assert.throws(() => domeRecipe('angle', { ...DEFAULT_DOME_DRAFT, angle: '-161' }));
});

test('saved dome settings reopen exactly and unreadable data remains protected', () => {
  const draft = { ...DEFAULT_DOME_DRAFT, from: '-20', to: '60' };
  assert.deepEqual(readDomeDraft(JSON.stringify(draft)), { draft });
  assert.ok(readDomeDraft('{bad').error);
  assert.deepEqual(readDomeDraft(null), { draft: DEFAULT_DOME_DRAFT });
  let reads = 0;
  assert.ok(
    readDomeDraft(() => {
      reads++;
      throw Error('Storage unavailable');
    }).error,
  );
  assert.equal(reads, 1);
});

test('dome timing accepts millisecond precision without accepting fractional milliseconds', () => {
  for (const duration of ['1.001', '1.003', '1.015'])
    assert.equal(
      domeRecipe('sweep', { ...DEFAULT_DOME_DRAFT, duration }).steps[0].durationMs,
      Math.round(Number(duration) * 1000),
    );
  assert.throws(() => domeRecipe('sweep', { ...DEFAULT_DOME_DRAFT, duration: '1.0005' }));
});

test('explicitly saved offline dome settings survive reopening and transfer without playback', async () => {
  const data = new Map<string, string>();
  const storage = {
    load: (key: string) => data.get(key) ?? null,
    save: (key: string, value: string) => {
      data.set(key, value);
    },
  };
  const preferences = new DemoPreferences(storage, () => null);
  const value = JSON.stringify({ ...DEFAULT_DOME_DRAFT, from: '-30', to: '70' });
  await preferences.save('library.dome.v1', value);
  const reopened = new DemoPreferences(storage, () => null);
  assert.equal(reopened.load('library.dome.v1'), value);
  const target = new Map<string, string>();
  await reopened.transfer({
    loadPreference: (key) => target.get(key) ?? null,
    savePreference: (key, saved) => {
      target.set(key, saved);
    },
  });
  assert.equal(target.get('library.dome.v1'), value);
});
