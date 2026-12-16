import { DroidResponseError } from '../../core/controller.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutomationRunner } from '../../core/automation.ts';
import type { Recipe, RunSnapshot } from '../../core/automation.ts';
import { PatrolRunner } from '../../app/session/PatrolRunner.ts';
import { animationTimelines } from '../../core/animationTimelines.ts';
import { blockedInPark } from '../../core/park.ts';

for (const unsupported of [false, true])
  for (const patrol of [false, true])
    test(`${unsupported ? 'Optional modes absent: ' : ''}${patrol ? 'Patrol' : 'Protocol'} retains animation cues in Park and skips wheels`, async () => {
      let now = 0;
      const sent: any[] = [];
      const lights: any[] = [];
      const states: RunSnapshot[] = [];
      let prepared = 0;
      let finished = 0;
      let reads = 0;
      const duration = animationTimelines[30].durationMs + 100;
      const recipe: Recipe = {
        version: 1,
        name: 'Park animation',
        steps: [
          {
            id: 'animation',
            atMs: 0,
            durationMs: duration,
            repeat: 2,
            action: { type: 'animation', id: 30 },
          },
        ],
      };
      if (!patrol)
        recipe.steps.push({
          id: 'drive',
          atMs: duration * 2,
          durationMs: 100,
          action: { type: 'drive', speed: 50, heading: 0 },
        });
      const create = (changed: (s: RunSnapshot) => void) =>
        new AutomationRunner(
          {
            parked: true,
            replaceSources: async () => {},
            armMotion() {},
            stop: async () => {},
            parkAnimation: {
              prepareLights: async () => {
                prepared++;
              },
              readDome: async () => {
                reads++;
                return 20;
              },
              startLights: async (recipe) => {
                lights.push(recipe);
              },
              finishLights: async () => {
                finished++;
                now += 1600;
              },
            },
            execute: async (command) => {
              sent.push(command);
              if (unsupported && command.did === 23 && [10, 45, 47].includes(command.cid))
                throw new DroidResponseError({ ...command, flags: 1, seq: 1, error: 2 });
            },
          },
          changed,
          {
            now: () => now,
            wait: async (ms) => {
              now += ms;
            },
          },
        );
      const runner = patrol
        ? new PatrolRunner(
            create,
            async () => {},
            (s) => states.push(s),
          )
        : create((s) => states.push(s));
      await runner.play(recipe);
      assert.equal(states.at(-1)?.status, 'completed', JSON.stringify(states.at(-1)));
      assert.ok(
        sent.some((c) => c.did === 26 && c.cid === 7),
        'animation sound must play',
      );
      assert.ok(
        sent.some((c) => c.did === 23 && c.cid === 15),
        'animation dome must move',
      );
      assert.equal(lights.length, 2, 'both animation iterations must play lights');
      assert.equal(reads, 2);
      assert.equal(finished, 2);
      assert.ok(prepared > 0);
      assert.ok(
        sent.every((c) => !blockedInPark(c)),
        'no opaque animation or wheel movement',
      );
    });

for (const phase of ['prepare', 'cue', 'cleanup'])
  test(`Park protocol cancellation during ${phase} prevents subsequent cues`, async () => {
    let now = 0;
    let cues = 0;
    const states: RunSnapshot[] = [];
    const runner = new AutomationRunner(
      {
        parked: true,
        replaceSources: async () => {},
        armMotion() {},
        stop: async () => {},
        parkAnimation: {
          prepareLights: async () => {
            if (phase === 'prepare') await runner.cancel(false);
          },
          readDome: async () => 0,
          startLights: async () => {},
          finishLights: async () => {
            if (phase === 'cleanup') await runner.cancel(false);
          },
        },
        execute: async (c) => {
          if (c.did === 26 && c.cid === 7) {
            cues++;
            if (phase === 'cue') await runner.cancel(false);
          }
        },
      },
      (s) => states.push(s),
      {
        now: () => now,
        wait: async (ms) => {
          now += ms;
        },
      },
    );
    await runner.play({
      version: 1,
      name: 'Cancel',
      steps: [
        { id: 'a', atMs: 0, durationMs: 1000, repeat: 2, action: { type: 'animation', id: 30 } },
      ],
    });
    assert.equal(states.at(-1)?.status, 'cancelled');
    assert.equal(cues, phase === 'prepare' ? 0 : 1);
  });

test('a stalled Park animation acknowledgment expires without renewing its lease', async () => {
  let release!: () => void;
  let renewals = 0;
  const states: RunSnapshot[] = [];
  const sent: number[] = [];
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const runner = new AutomationRunner(
    {
      parked: true,
      replaceSources: async () => {},
      armMotion() {},
      stop: async () => {},
      acquireSourceLease: async () => {},
      renewSourceLease: () => {
        renewals++;
      },
      releaseSourceLease: () => {},
      parkAnimation: {
        prepareLights: async () => {},
        readDome: async () => 0,
        startLights: async () => {},
        finishLights: async () => {},
      },
      execute: async (c) => {
        sent.push(c.cid);
        await pending;
      },
    },
    (s) => states.push(s),
  );
  const playing = runner.play({
    version: 1,
    name: 'Blocked',
    steps: [{ id: 'a', atMs: 0, durationMs: 1000, action: { type: 'animation', id: 30 } }],
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(renewals, 0);
  release();
  await playing;
  assert.equal(sent.length, 1);
  assert.equal(states.at(-1)?.status, 'failed');
  assert.match(states.at(-1)?.error ?? '', /expired/);
});

test('audio-only Park animations repeat after delayed stop acknowledgments', async () => {
  let now = 0;
  let sounds = 0;
  const states: RunSnapshot[] = [];
  const runner = new AutomationRunner(
    {
      parked: true,
      replaceSources: async () => {},
      armMotion() {},
      stop: async () => {},
      parkAnimation: {
        prepareLights: async () => {
          throw Error('No LED preparation expected');
        },
        readDome: async () => {
          throw Error('No dome read expected');
        },
        startLights: async () => {},
        finishLights: async () => {
          throw Error('No LED cleanup expected');
        },
      },
      execute: async (c) => {
        if (c.did === 26 && c.cid === 7) sounds++;
        now += 40;
      },
    },
    (s) => states.push(s),
    {
      now: () => now,
      wait: async (ms) => {
        now += ms;
      },
    },
  );
  await runner.play({
    version: 1,
    name: 'Audio repeats',
    steps: [
      { id: 'a', atMs: 0, durationMs: 500, repeat: 2, action: { type: 'animation', id: 55 } },
    ],
  });
  assert.equal(states.at(-1)?.status, 'completed', states.at(-1)?.error ?? '');
  assert.equal(sounds, 2);
});

test('Park animation replaces a preceding static light owner before starting its LED schedule', async () => {
  const { ResourceArbiter } = await import('../../core/ownership.ts');
  const { compileNordicInlineLedRecipe } = await import('../../core/ramRecipe.ts');
  const owners = new ResourceArbiter();
  let now = 0;
  let lights = 0;
  let replacements = 0;
  const states: RunSnapshot[] = [];
  const execute = async (c: any) => {
    const conflict = owners.conflicts(c);
    if (conflict) throw conflict;
    owners.accept(c);
  };
  const runner = new AutomationRunner(
    {
      parked: true,
      replaceSources: async () => {
        replacements++;
        now += 320;
        owners.clear();
      },
      armMotion() {},
      stop: async () => {},
      parkAnimation: {
        prepareLights: async () => {},
        readDome: async () => 0,
        startLights: async (recipe) => {
          await execute(compileNordicInlineLedRecipe(recipe).command);
          lights++;
        },
        finishLights: async () => {
          owners.confirmDeviceLightsReleased();
        },
      },
      execute,
    },
    (s) => states.push(s),
    {
      now: () => now,
      wait: async (ms) => {
        now += ms;
      },
    },
  );
  await runner.play({
    version: 1,
    name: 'Lights then animation',
    steps: [
      {
        id: 'lights',
        atMs: 0,
        durationMs: 100,
        action: { type: 'lights', values: [1, 2, 3, 4, 5, 6, 7, 8] },
      },
      { id: 'animation', atMs: 100, durationMs: 1000, action: { type: 'animation', id: 30 } },
    ],
  });
  assert.equal(states.at(-1)?.status, 'completed', states.at(-1)?.error ?? '');
  assert.equal(lights, 1);
  assert.equal(replacements, 2);
});
