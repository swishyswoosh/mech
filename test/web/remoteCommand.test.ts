import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeRemoteCommand } from '../../web/remoteCommand.ts';
import { commands } from '../../core/commands.ts';
import type { RemoteCommandContext } from '../../web/remoteCommand.ts';

const context: RemoteCommandContext = {
  catalogs: new Map([
    ['animations', [{ id: 'a', firmware_id: 7, available: true, effects: ['motion'] }]],
  ]),
  motionSupported: true,
  localProtocol: false,
};

test('remote command decoding retains duration, selected channels and motion admission', () => {
  const dome = decodeRemoteCommand(commands.head(20), context);
  assert.deepEqual(
    [dome.action, dome.motionAction, dome.duration, dome.parameters],
    ['dome', 'dome', 5000, { degrees: 20 }],
  );
  const light = decodeRemoteCommand(
    { did: 26, cid: 14, data: Uint8Array.of(0, 0x81, 12, 34) },
    context,
  );
  assert.deepEqual(light.parameters, { settings: { front_dome_red: 12, projector: 34 } });
  assert.equal(decodeRemoteCommand(commands.animation(7), context).motionAction, 'animation');
  assert.throws(
    () => decodeRemoteCommand(commands.animation(7), { ...context, motionSupported: false }),
    /unavailable/,
  );
  assert.equal(decodeRemoteCommand(commands.stopAudio(), context).action, 'activity.stop');
  assert.equal(
    decodeRemoteCommand(commands.stopAudio(), { ...context, localProtocol: true }).action,
    'audio.stop',
  );
});
