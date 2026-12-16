import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteSession } from '../../web/remoteSession.ts';
import { SessionStore } from '../../app/session/store.ts';
import { commands } from '../../core/commands.ts';
import { AutomationRunner } from '../../core/automation.ts';

function fixture(hold?: (path: string, value: any) => Promise<void>) {
  let parked = false;
  let token = 0;
  const sent: any[] = [];
  const state = () => ({
    droid_id: 'r2',
    name: 'Fixture',
    capabilities: { motion: true },
    session: {
      ...new SessionStore({ state: 'ready', detail: '', packets: [], parked }).getSnapshot(),
    },
  });
  const port = new RemoteSession({
    base: 'https://fixture/api/v1/',
    clientId: 'tab',
    fetch: async (url, options) => {
      const path = String(url);
      const body = options?.body ? JSON.parse(String(options.body)) : {};
      let value: any = {};
      if (path.endsWith('/preferences')) value = { revision: 0, values: {} };
      else if (path.includes('/catalogs/')) value = { items: [] };
      else if (path.endsWith('/operations')) value = { operation_id: 'op', state: 'completed' };
      else if (path.endsWith('/park')) {
        parked = body.parked;
        value = state();
      } else if (path.endsWith('/motion/open'))
        value = { lease_id: 'lease', token: String(++token) };
      else if (path.endsWith('/motion/command')) {
        sent.push(body);
        value = {
          state: 'dispatched',
          confirmation: body.action === 'renew' ? 'none' : 'ack',
          token: String(++token),
        };
      } else if (path.endsWith('/r2')) value = state();
      await hold?.(path, value);
      return new Response(JSON.stringify(value));
    },
  });
  return { port, sent };
}

test('snapshots captured before and during Park cannot reopen wheel admission', async (t) => {
  let holdReads = false;
  let finishPark: () => void = () => {};
  const pending: Array<() => void> = [];
  const { port, sent } = fixture(async (path, value) => {
    if (path.endsWith('/r2') && holdReads) {
      value.session.parked = false;
      await new Promise<void>((resolve) => pending.push(resolve));
    }
    if (path.endsWith('/park'))
      await new Promise<void>((resolve) => {
        finishPark = resolve;
      });
  });
  t.after(() => port.dispose());
  await port.selectDroid('r2');
  holdReads = true;
  const old = port.refresh();
  await new Promise((r) => setTimeout(r, 0));
  const parking = port.setParked(true);
  await new Promise((r) => setTimeout(r, 0));
  const during = port.refresh();
  await new Promise((r) => setTimeout(r, 0));
  pending.shift()!();
  await old;
  assert.equal(port.parked, true);
  assert.equal(port.motionAvailable, false);
  assert.throws(() => port.drive(0, -1), /Park/);
  finishPark();
  await parking;
  pending.shift()!();
  await during;
  assert.equal(port.parked, true);
  assert.equal(sent.length, 0);
});

test('remote Park persists through STOP; local protocol startup does not cancel its own initiating view', async (t) => {
  const { port, sent } = fixture();
  t.after(() => port.dispose());
  await port.selectDroid('r2');
  await port.setParked(true);
  let canceled = 0;
  port.registerCancel(() => canceled++);
  await port.requestLocalStart('automation');
  assert.equal(canceled, 0);
  const events: any[] = [];
  port.subscribeEvents((e) => events.push(e));
  await port.execute(commands.audio(1609));
  assert.equal(sent.at(-1).action, 'protocol');
  assert.equal(sent.at(-1).parameters.action, 'sound.play');
  assert.ok(
    events.some(
      (e) => e.type === 'command' && e.did === 26 && e.cid === 7 && e.phase === 'acknowledged',
    ),
  );
  await port.stop();
  assert.equal(port.parked, true);
  assert.throws(() => port.drive(0, -1), /Park/);
  await port.setParked(false);
  assert.equal(port.parked, false);
});

test('remote protocol command acknowledgments satisfy event waits while drive cues are skipped', async (t) => {
  const { port, sent } = fixture();
  t.after(() => port.dispose());
  await port.selectDroid('r2');
  await port.setParked(true);
  const states: string[] = [];
  const runner = new AutomationRunner(port, (s) => states.push(s.status));
  await runner.play(
    {
      version: 1,
      name: 'Cue acknowledgment',
      steps: [
        {
          id: 'wait',
          atMs: 0,
          durationMs: 180,
          action: {
            type: 'wait-event',
            event: { type: 'command-acknowledged', did: 23, cid: 15 },
            onTimeout: 'fail-run',
          },
        },
        { id: 'dome', atMs: 0, durationMs: 180, action: { type: 'head', degrees: 30 } },
        { id: 'audio', atMs: 0, durationMs: 180, action: { type: 'audio', sector: 1609 } },
        {
          id: 'drive',
          atMs: 0,
          durationMs: 180,
          action: { type: 'drive', speed: 30, heading: 90 },
        },
      ],
    },
    () => port.requestLocalStart('automation'),
  );
  assert.equal(states.at(-1), 'completed');
  assert.ok(sent.some((c) => c.parameters.action === 'sound.play'));
  assert.ok(!sent.some((c) => c.parameters.action === 'heading'));
});
