import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteSession } from '../../web/remoteSession.ts';
import { SessionStore } from '../../app/session/store.ts';
import { stopPlan } from '../../core/gates.ts';
import { commands } from '../../core/commands.ts';

for (const unsupported of [false, true])
  test(`remote animation cleanup (${unsupported ? 'optional modes absent' : 'all supported'}) sends every stop command through its live protocol lease`, async (t) => {
    const sent: Array<{ action: string; parameters: { action: string } }> = [];
    let token = 0;
    const port = new RemoteSession({
      base: 'https://fixture/api/v1/',
      clientId: 'patrol',
      fetch: async (url, options) => {
        const path = String(url);
        const body = JSON.parse(String(options?.body ?? '{}'));
        let value: unknown = {};
        if (path.endsWith('/r2')) {
          value = {
            droid_id: 'r2',
            capabilities: { motion: true },
            session: new SessionStore({ state: 'ready', detail: '', packets: [] }).getSnapshot(),
          };
        } else if (path.endsWith('/preferences')) {
          value = { revision: 0, values: {} };
        } else if (path.includes('/catalogs/')) {
          value = { items: [] };
        } else if (path.endsWith('/operations')) {
          value = { operation_id: 'op', state: 'completed' };
        } else if (path.endsWith('/motion/open')) {
          value = { lease_id: 'lease', token: String(++token) };
        } else if (path.endsWith('/motion/command')) {
          sent.push(body);
          const cid = (
            { 'idle-animations.stop': 10, 'trophy.stop': 45, 'interaction.stop': 47 } as Record<
              string,
              number
            >
          )[body.parameters.action];
          value =
            unsupported && cid
              ? {
                  state: 'dispatched',
                  confirmation: 'unsupported',
                  token: String(++token),
                  evidence: { did: 23, cid, sequence: token, error: 2 },
                }
              : { state: 'dispatched', confirmation: 'ack', token: String(++token) };
        }
        return new Response(JSON.stringify(value));
      },
    });
    t.after(() => port.dispose());
    await port.selectDroid('r2');
    await port.requestLocalStart('automation');
    for (const command of stopPlan('heading')) await port.execute(command);
    assert.deepEqual(
      sent.map((c) => c.parameters.action),
      [
        'animation.stop',
        'head-tracking.stop',
        'idle-animations.stop',
        'interaction.stop',
        'trophy.stop',
        'stance.stop',
        'heading',
        'audio.stop',
      ],
    );
    assert.ok(sent.every((c) => c.action === 'protocol'));

    const toggles = [
      commands.headTracking,
      commands.idleAnimations,
      commands.droidInteraction,
      commands.trophy,
    ];
    for (const toggle of toggles) await assert.rejects(port.execute(toggle(true)), /unavailable/);
    await port.stop();
    for (const toggle of toggles) await assert.rejects(port.execute(toggle(false)), /unavailable/);
  });

for (const [cue, cid, error] of [
  ['heading', 7, 2],
  ['head-tracking.stop', 41, 2],
  ['idle-animations.stop', 10, 4],
  ['idle-animations.stop', 47, 2],
] as const) {
  test(`remote cleanup rejects unsupported claim for ${cue}/${cid}/${error}`, async () => {
    const { RemoteMotion } = await import('../../web/remoteMotion.ts');
    let expired = 0;
    let released = 0;
    const motion = new RemoteMotion(
      async <T>(path: string) => {
        if (path.endsWith('/open')) return { lease_id: 'lease', token: 'token' } as T;
        if (path.endsWith('/release')) {
          released++;
          return { state: 'completed' } as T;
        }
        return {
          state: 'dispatched',
          confirmation: 'unsupported',
          token: 'next',
          evidence: { did: cid === 7 ? 22 : 23, cid, error, sequence: 1 },
        } as T;
      },
      'patrol',
      () => {},
      () => {
        expired++;
      },
    );
    await assert.rejects(
      motion.set('/motion', 'protocol', { action: cue, parameters: {} }, 250),
      /acknowledgment missing/,
    );
    assert.equal(expired, 1);
    assert.equal(released, 1);
    assert.equal(motion.active, false);
  });
}
