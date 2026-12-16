import test from 'node:test';
import assert from 'node:assert/strict';
import { stepDraft, applyStepDraft } from '../../../app/workshop/protocolStepDraft.ts';
import { panicProtocol } from '../../../core/panic.ts';
import { serializeRecipe } from '../../../core/automation.ts';
test('ordinary step form reproduces all four Panic actions and parallel timing', () => {
  const expected = panicProtocol(2000);
  const steps = expected.steps.map((step) => {
    const base = { ...step, atMs: 9000, durationMs: 1000 };
    const draft = stepDraft(base);
    draft.start = '0';
    draft.duration = String(step.durationMs / 1000);
    return applyStepDraft(base, draft);
  });
  assert.deepEqual(steps, expected.steps);
  assert.doesNotThrow(() => serializeRecipe({ ...expected, steps }));
});
test('step fields allow signed dome angles and precise half-cycle and reject incomplete numbers', () => {
  const step = panicProtocol(2000).steps[1];
  const draft = stepDraft(step);
  draft.to = '-55';
  draft.halfCycle = '0.75';
  assert.deepEqual(applyStepDraft(step, draft), step);
  for (const value of ['', ' ', '-', 'NaN', 'Infinity']) {
    assert.throws(() => applyStepDraft(step, { ...draft, duration: value }));
  }
  assert.throws(() => applyStepDraft(step, { ...draft, duration: '-1' }));
  assert.throws(() => applyStepDraft(step, { ...draft, halfCycle: '0.1' }));
});
test('form edits do not mutate the original step and synchronize light duration', () => {
  const step = panicProtocol(2000).steps[3];
  const before = JSON.stringify(step);
  const draft = stepDraft(step);
  draft.duration = '9';
  draft.mode = 'pulse';
  draft.values[0] = '128';
  const updated = applyStepDraft(step, draft);
  assert.equal(JSON.stringify(step), before);
  assert.equal(updated.durationMs, 9000);
  assert.equal(updated.action.type, 'light-effect');
  if (updated.action.type === 'light-effect') {
    assert.equal(updated.action.effect.durationMs, 9000);
    assert.equal(updated.action.effect.mode, 'pulse');
    assert.equal(updated.action.values[0], 128);
  }
});
test('readable speed percentages round trip every wheel command byte', () => {
  for (let speed = 0; speed <= 255; speed++) {
    const step = {
      id: 'drive',
      atMs: 0,
      durationMs: 1000,
      action: { type: 'forward' as const, speed },
    };
    assert.deepEqual(applyStepDraft(step, stepDraft(step)), step);
  }
});
test('blank action defaults can be edited into Panic without using its template', () => {
  const input = [
    { id: 'sound', atMs: 0, durationMs: 1000, action: { type: 'audio' as const, sector: 1609 } },
    {
      id: 'dome',
      atMs: 1000,
      durationMs: 1000,
      action: { type: 'dome-oscillate' as const, from: 0, to: 0, halfCycleMs: 1000 },
    },
    { id: 'drive', atMs: 2000, durationMs: 1000, action: { type: 'forward' as const, speed: 0 } },
    {
      id: 'lights',
      atMs: 3000,
      durationMs: 1000,
      action: {
        type: 'light-effect' as const,
        values: Array(8).fill(0),
        selected: Array(8).fill(false),
        effect: { mode: 'steady' as const, periodMs: 2000, low: 10, high: 90, durationMs: null },
      },
    },
  ];
  const steps = input.map((step) => {
    const d = stepDraft(step);
    d.start = '0';
    d.duration = '2';
    if (step.action.type === 'audio') d.sector = '3797';
    if (step.action.type === 'dome-oscillate') {
      d.from = '55';
      d.to = '-55';
      d.halfCycle = '0.75';
    }
    if (step.action.type === 'forward') {
      d.speed = '25';
      d.duration = '3';
    }
    if (step.action.type === 'light-effect') {
      d.mode = 'flash';
      d.period = '1';
      d.low = '0';
      d.high = '100';
      d.duration = '6';
      d.values = ['255', '0', '0', '255', '0', '0', '255', '255'];
      d.selected = Array(8).fill(true);
    }
    return applyStepDraft(step, d);
  });
  const comparable = (steps: typeof input | ReturnType<typeof panicProtocol>['steps']) =>
    steps.map(({ id, ...step }) => step);
  assert.deepEqual(comparable(steps), comparable(panicProtocol(2000).steps));
});
