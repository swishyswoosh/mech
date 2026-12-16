import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animationTimelines } from '../../../core/animationTimelines.ts';
import { parkAnimationSchedule, runParkAnimation } from '../../../core/parkAnimation.ts';
import { blockedInPark } from '../../../core/park.ts';
import { compileNordicInlineLedRecipe } from '../../../core/ramRecipe.ts';
test('all built-ins retain non-wheel cues and compile bounded LED schedules', () => {
  assert.equal(animationTimelines.length, 56);
  for (const timeline of animationTimelines) {
    const schedule = parkAnimationSchedule(timeline);
    assert.equal(
      schedule.filter((c) => c.command && !c.dome).length,
      timeline.cues.filter((c) => ['audio', 'stance'].includes(c.kind)).length,
    );
    for (const cue of schedule) {
      if (cue.command) assert.equal(blockedInPark(cue.command), false);
      if (cue.lights) {
        const compiled = compileNordicInlineLedRecipe(cue.lights);
        assert.ok(compiled.bytes.length <= 1000);
        assert.equal(cue.lights.frames[0].atMs, 0);
      }
    }
  }
  assert.equal(parkAnimationSchedule(animationTimelines[5]).find((c) => c.lights)?.atMs, 333);
});
const fixture = () => {
  let now = 0;
  const sent: any[] = [];
  return {
    sent,
    port: {
      current: () => true,
      now: () => now,
      wait: async (ms: number) => {
        now += ms;
      },
      prepareLights: async () => {},
      readDome: async () => 0,
      startLights: async (r: any) => {
        sent.push(r);
      },
      finishLights: async () => {},
      execute: async (c: any) => {
        sent.push(c);
      },
      armMotion: () => {},
    },
  };
};
test('audio-only built-in plays without an immediate stop', async () => {
  const { port, sent } = fixture();
  await runParkAnimation(animationTimelines[55], port);
  assert.deepEqual(
    sent.map((c) => [c.did, c.cid]),
    [[26, 7]],
  );
});
test('revocation during an acknowledgment prevents subsequent cues', async () => {
  const { port, sent } = fixture();
  let current = true;
  port.current = () => current;
  port.execute = async (c) => {
    sent.push(c);
    current = false;
  };
  await assert.rejects(runParkAnimation(animationTimelines[0], port), /canceled/);
  assert.equal(sent.filter((c) => c.did).length, 1);
});
test('revocation during LED preparation prevents any playback', async () => {
  const { port, sent } = fixture();
  let current = true;
  port.current = () => current;
  port.prepareLights = async () => {
    current = false;
  };
  await assert.rejects(runParkAnimation(animationTimelines[0], port), /canceled/);
  assert.equal(sent.length, 0);
});
test('dome transitions interpolate from observed position and preempt overlapping segments', () => {
  const timeline = {
    id: 0,
    durationMs: 500,
    cues: [
      { kind: 'dome' as const, atMs: 0, degrees: 60, transitionMs: 400 },
      { kind: 'dome' as const, atMs: 200, degrees: -20, transitionMs: 200 },
    ],
  };
  const cues = parkAnimationSchedule(timeline, 20).filter((c) => c.dome);
  const values = cues.map((c) => [c.atMs, new DataView(c.command!.data.buffer).getFloat32(0)]);
  assert.deepEqual(values, [
    [100, 30],
    [200, 40],
    [300, 10],
    [400, -20],
  ]);
});
test('invalid initial dome reading fails before actuator cues', async () => {
  const { port, sent } = fixture();
  port.readDome = async () => NaN;
  await assert.rejects(runParkAnimation(animationTimelines[0], port), /Invalid dome/);
  assert.equal(sent.length, 0);
});
test('natural playback retains all audio and stance cues without wheel output', async () => {
  for (const timeline of animationTimelines) {
    const { port, sent } = fixture();
    await runParkAnimation(timeline, port);
    assert.equal(
      sent.filter((c) => c.did === 26 && c.cid === 7).length,
      timeline.cues.filter((c) => c.kind === 'audio').length,
    );
    assert.equal(
      sent.filter((c) => c.did === 23 && c.cid === 13).length,
      timeline.cues.filter((c) => c.kind === 'stance').length,
    );
    assert.equal(
      sent.some((c) => c.did === 22 || (c.did === 23 && c.cid === 5)),
      false,
    );
  }
});
test('a stalled transport cannot renew its scheduler lease', async () => {
  const { port } = fixture();
  let renewals = 0;
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const run = runParkAnimation(animationTimelines[55], {
    ...port,
    acquireSourceLease: async () => {},
    renewSourceLease: () => {
      renewals++;
    },
    releaseSourceLease: () => {},
    execute: () => pending,
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(renewals, 0);
  finish();
  await assert.rejects(run, /expired/);
});
test('LED cleanup waits for the complete schedule after delayed launch', async () => {
  let now = 0;
  let finished = 0;
  const timeline = {
    id: 0,
    durationMs: 1000,
    cues: [
      { kind: 'audio' as const, atMs: 0, sector: 2463 },
      {
        kind: 'firmware-led-controls' as const,
        atMs: 0,
        controls: Array(8).fill(0),
        transitionMs: 1000,
      },
    ],
  };
  const { port } = fixture();
  await runParkAnimation(timeline, {
    ...port,
    now: () => now,
    wait: async (ms) => {
      now += ms;
    },
    execute: async () => {
      now += 200;
    },
    finishLights: async () => {
      finished = now;
    },
  });
  assert.equal(finished, 1200);
});
test('expired manual animation requests never enter session startup', async () => {
  const { DroidSession } = await import('../../../app/session/DroidSession.ts');
  const { RemoteSession } = await import('../../../web/remoteSession.ts');
  const { commands } = await import('../../../core/commands.ts');
  const { CommandExpiredError } = await import('../../../core/gates.ts');
  for (const session of [DroidSession.prototype, RemoteSession.prototype])
    await assert.rejects(
      session.executeManual(commands.animation(7), { current: () => false }),
      CommandExpiredError,
    );
});
