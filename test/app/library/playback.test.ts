import { LibraryPlayback } from '../../../app/library/playback.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  libraryItem,
  libraryItems,
  loadFavorites,
  toggleFavorite,
} from '../../../app/library/catalog.ts';
import { sounds } from '../../../core/catalogs.ts';
import { actionSchedules } from '../../../core/actionSchedules.ts';
test('live library descriptions retain schedule tracks and unknown physical completion', () => {
  const drive = libraryItem('animation:11')!;
  assert.match(drive.description, /dome/i);
  assert.match(drive.description, /drive speed/i);
  assert.match(drive.description, /11.04/);
  assert.match(drive.description, /completion unknown/i);
  assert.ok(actionSchedules.find((item) => item.id === 11)!.audioSectors.includes(3607));
  assert.equal(actionSchedules.find((item) => item.id === 11)!.scheduleMs, 11041);
  assert.equal(
    sounds.some((item) => item.sector === 3607),
    false,
  );
  assert.ok(actionSchedules.find((item) => item.id === 55)!.audioSectors.includes(2970));
  assert.match(libraryItem('animation:55')!.description, /completion unknown/i);
});
test('live favorites validate persistent keys and category labels follow catalog names', () => {
  assert.deepEqual(loadFavorites('["animation:7","sound:23","animation:999","bogus","sound:23"]'), [
    'animation:7',
    'sound:23',
  ]);
  assert.deepEqual(toggleFavorite(['animation:7'], 'animation:7'), []);
  assert.deepEqual(toggleFavorite([], 'sound:23'), ['sound:23']);
  assert.deepEqual(loadFavorites('bad'), []);
  assert.equal(libraryItems.find((item) => item.name === 'Chatty 17')?.category, 'Chatty');
  assert.equal(libraryItems.find((item) => item.name === 'Fall')?.category, 'Effects');
});
test('playback uses matching ACK and elapsed only, never inferred schedule completion', () => {
  const playback = new LibraryPlayback();
  const command = { type: 'command' as const, did: 0x17, cid: 5, data: [0, 7] };
  playback.accept({ ...command, id: 1, at: 100, phase: 'requested' });
  assert.equal(playback.state?.status, 'requested');
  playback.accept({ ...command, id: 2, at: 120, phase: 'acknowledged' });
  assert.equal(playback.state?.ackAt, 120);
  assert.equal(playback.elapsed(10000), 9880);
  assert.equal(playback.state?.status, 'acknowledged');
  playback.accept({
    type: 'command',
    id: 3,
    at: 10001,
    did: 0x17,
    cid: 43,
    data: [],
    phase: 'acknowledged',
  });
  assert.equal(playback.state?.status, 'stop-acknowledged');
});
test('queued duplicate playback ACKs cannot acknowledge the newer request, and STOP fences late replies', () => {
  const playback = new LibraryPlayback();
  const command = { type: 'command' as const, did: 0x17, cid: 5, data: [0, 7] };
  playback.accept({ ...command, id: 1, at: 100, phase: 'requested' });
  playback.accept({ ...command, id: 2, at: 110, phase: 'requested' });
  playback.accept({ ...command, id: 3, at: 120, phase: 'acknowledged' });
  assert.equal(playback.state?.status, 'requested');
  playback.accept({ ...command, id: 4, at: 130, phase: 'acknowledged' });
  assert.equal(playback.state?.ackAt, 130);
  playback.accept({ ...command, id: 5, at: 140, phase: 'requested' });
  playback.interrupt();
  playback.accept({ ...command, id: 6, at: 150, phase: 'acknowledged' });
  assert.equal(playback.state?.status, 'interrupted');
});
test('fresh library always supplies both scoped stops independently of playback or group', async () => {
  const { libraryStops } = await import('../../../app/library/playback.ts');
  assert.deepEqual(
    Object.values(libraryStops).map((item) => [
      item.label,
      item.build().did,
      item.build().cid,
      Array.from(item.build().data),
    ]),
    [
      ['Stop animation', 0x17, 43, []],
      ['Stop all audio', 0x1a, 10, []],
    ],
  );
});
test('a scoped STOP acknowledgement fences the pending playback reply', () => {
  const playback = new LibraryPlayback();
  const command = { type: 'command' as const, did: 0x17, cid: 5, data: [0, 7] };
  playback.accept({ ...command, id: 1, at: 100, phase: 'requested' });
  playback.accept({
    type: 'command',
    id: 2,
    at: 110,
    did: 0x17,
    cid: 43,
    data: [],
    phase: 'acknowledged',
  });
  playback.accept({ ...command, id: 3, at: 120, phase: 'acknowledged' });
  assert.equal(playback.state?.status, 'stop-acknowledged');
});

test('local animation phases stay authoritative while firmware commands arrive', () => {
  const playback = new LibraryPlayback();
  playback.accept({ type: 'local-animation', id: 1, at: 10, animationId: 7, phase: 'playing' });
  assert.equal(playback.state?.status, 'playing');
  assert.equal(
    playback.accept({
      type: 'command',
      id: 2,
      at: 11,
      did: 26,
      cid: 7,
      data: [0, 1],
      phase: 'requested',
    }),
    false,
  );
  assert.equal(
    playback.accept({
      type: 'command',
      id: 3,
      at: 12,
      did: 23,
      cid: 43,
      data: [],
      phase: 'acknowledged',
    }),
    false,
  );
  playback.accept({ type: 'local-animation', id: 4, at: 20, animationId: 7, phase: 'completed' });
  assert.equal(playback.state?.status, 'completed');
});

test('sound playback tracks failures and only accepts its own scoped stop', () => {
  const playback = new LibraryPlayback();
  const command = { type: 'command' as const, did: 26, cid: 7, data: [0, 1] };
  playback.accept({ ...command, id: 1, at: 10, phase: 'requested' });
  playback.accept({ ...command, id: 2, at: 11, phase: 'failed', error: 'rejected' });
  assert.equal(playback.state?.kind, 'sound');
  assert.equal(playback.state?.error, 'rejected');
  assert.equal(playback.elapsed(50), 0);
  assert.equal(
    playback.accept({
      type: 'command',
      id: 3,
      at: 12,
      did: 23,
      cid: 43,
      data: [],
      phase: 'acknowledged',
    }),
    false,
  );
  playback.accept({
    type: 'command',
    id: 4,
    at: 13,
    did: 26,
    cid: 10,
    data: [],
    phase: 'acknowledged',
  });
  assert.equal(playback.state?.status, 'stop-acknowledged');
});
