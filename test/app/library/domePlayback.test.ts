import test from 'node:test';
import assert from 'node:assert/strict';
import { DomePlayback } from '../../../app/library/DomePlayback.ts';
import { domeRecipe, DEFAULT_DOME_DRAFT } from '../../../app/library/domeAnimations.ts';
import { DemoSession } from '../../../app/session/DemoSession.ts';
import { DemoPreferences } from '../../../app/session/DemoPreferences.ts';

test('cancelling pending dome admission cannot launch a later sweep', async () => {
  const session = new DemoSession(
    new DemoPreferences({ load: () => null, save: () => {} }, () => null),
  );
  let finish!: () => void;
  const admission = new Promise<void>((resolve) => {
    finish = resolve;
  });
  session.requestLocalStart = async () => {
    session.cancelLocalSources();
    await admission;
  };
  const sent: number[] = [];
  const execute = session.execute;
  session.execute = async (command) => {
    if (command.did === 23 && command.cid === 15) sent.push(command.cid);
    return execute(command);
  };
  const states: string[] = [];
  const player = new DomePlayback(session, (state) => states.push(state.status));
  const run = player.play(domeRecipe('sweep', { ...DEFAULT_DOME_DRAFT, duration: '0.5' }));
  assert.equal(states.at(-1), 'preparing');
  await player.cancel();
  finish();
  await run;
  assert.deepEqual(sent, []);
  assert.equal(states.at(-1), 'cancelled');
  await player.cancel();
});
