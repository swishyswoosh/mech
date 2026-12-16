import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnsupportedModeStop, DroidResponseError } from '../../core/controller.ts';
import { commands } from '../../core/commands.ts';

for (const make of [commands.idleAnimations, commands.trophy, commands.droidInteraction]) {
  test(`optional disable ${make(false).cid} requires its exact unsupported response`, () => {
    const command = make(false);
    const packet = { ...command, flags: 1, seq: 1, error: 2 };
    assert.equal(isUnsupportedModeStop(command, new DroidResponseError(packet)), true);
    for (const changed of [{ did: 22 }, { cid: 41 }, { error: 4 }, { flags: 0 }])
      assert.equal(
        isUnsupportedModeStop(command, new DroidResponseError({ ...packet, ...changed })),
        false,
      );
    assert.equal(isUnsupportedModeStop(make(true), new DroidResponseError(packet)), false);
    assert.equal(
      isUnsupportedModeStop(command, new Error(`Droid error 2 (23/${command.cid})`)),
      false,
    );
    assert.equal(isUnsupportedModeStop(command, new Error('Response timeout')), false);
  });
}
for (const command of [commands.headTracking(false), commands.stop(), commands.stopAnimation()]) {
  test(`mandatory cleanup ${command.did}/${command.cid} cannot be optional`, () => {
    assert.equal(
      isUnsupportedModeStop(
        command,
        new DroidResponseError({ ...command, flags: 1, seq: 1, error: 2 }),
      ),
      false,
    );
  });
}
