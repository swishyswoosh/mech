import type { Command } from '../core/protocol.ts';
import { commands } from '../core/commands.ts';
import { sounds } from '../core/catalogs.ts';
export type CatalogItem = {
  id: string;
  available: boolean;
  effects: string[];
  firmware_id?: number;
  sector?: number;
};
export const unavailable = () =>
  new Error('This capability is unavailable in remote control mode.');
const animationSourceStops: Record<number, string> = {
  41: 'head-tracking.stop',
  10: 'idle-animations.stop',
  47: 'interaction.stop',
  45: 'trophy.stop',
};
export interface RemoteCommandContext {
  catalogs: ReadonlyMap<string, CatalogItem[]>;
  motionSupported: boolean;
  localProtocol: boolean;
}
export function decodeRemoteCommand(command: Command, context: RemoteCommandContext) {
  let action: string;
  let parameters: Record<string, unknown>;
  let motionAction: 'drive' | 'dome' | 'stance' | 'animation' | undefined;
  let duration = 60000;
  const data = Array.from(command.data);
  if (
    command.did === 22 &&
    command.cid === 8 &&
    data.length === 3 &&
    [0, 8, 16, 24].includes(data[2])
  ) {
    motionAction = 'drive';
    action = 'drive';
    parameters = { left: data[0], right: data[1], flags: data[2] };
  } else if (command.did === 23 && command.cid === 15 && data.length === 4) {
    const degrees = new DataView(Uint8Array.from(data).buffer).getFloat32(0, false);
    commands.head(degrees);
    motionAction = 'dome';
    action = 'dome';
    duration = 5000;
    parameters = { degrees };
  } else if (
    command.did === 23 &&
    command.cid === 13 &&
    data.length === 1 &&
    [1, 2, 3].includes(data[0])
  ) {
    motionAction = 'stance';
    action = 'stance';
    duration = 10000;
    parameters = {
      stance: ({ 1: 'three', 2: 'two', 3: 'waddle' } as Record<number, string>)[data[0]],
    };
  } else if (command.did === 26 && command.cid === 7 && data.length === 3 && data[2] === 0) {
    const sound = sounds.find((s) => s.sector === data[0] * 256 + data[1]);
    if (!sound) throw unavailable();
    action = 'sound.play';
    parameters = { sound_id: `sound:${sound.id}` };
  } else if (command.did === 26 && command.cid === 14 && data.length >= 3) {
    const mask = data[0] * 256 + data[1];
    if (mask < 1 || mask > 255) throw unavailable();
    const names = [
      'front_dome_red',
      'front_dome_green',
      'front_dome_blue',
      'readouts',
      'rear_dome_red',
      'rear_dome_green',
      'rear_dome_blue',
      'projector',
    ];
    const selected = names.filter((_, bit) => mask & (1 << bit));
    if (selected.length !== data.length - 2) throw unavailable();
    action = 'lights.apply';
    parameters = {
      settings: Object.fromEntries(selected.map((name, index) => [name, data[index + 2]])),
    };
  } else if (
    (command.did === 26 && command.cid === 10) ||
    (command.did === 23 && command.cid === 43)
  ) {
    action = 'activity.stop';
    parameters = {};
  } else if (command.did === 23 && command.cid === 5 && data.length === 2) {
    const item = context.catalogs
      .get('animations')
      ?.find(
        (i) =>
          i.firmware_id === data[0] * 256 + data[1] &&
          i.available &&
          (context.motionSupported || !i.effects.includes('motion')),
      );
    if (!item) throw unavailable();
    action = 'animation.play';
    parameters = { animation_id: item.id };
    if (item.effects.includes('motion')) motionAction = 'animation';
  } else if (
    context.localProtocol &&
    command.did === 23 &&
    data.length === 1 &&
    data[0] === 0 &&
    Object.hasOwn(animationSourceStops, command.cid)
  ) {
    action = animationSourceStops[command.cid];
    parameters = {};
  } else if (
    context.localProtocol &&
    command.did === 22 &&
    command.cid === 7 &&
    data.length === 4
  ) {
    action = 'heading';
    parameters = { speed: data[0], heading: data[1] * 256 + data[2], flags: data[3] };
  } else if (
    context.localProtocol &&
    command.did === 23 &&
    command.cid === 13 &&
    data.length === 1 &&
    data[0] === 0
  ) {
    action = 'stance.stop';
    parameters = {};
  } else throw unavailable();
  if (context.localProtocol) {
    if (command.did === 26 && command.cid === 10) action = 'audio.stop';
    if (command.did === 23 && command.cid === 43) action = 'animation.stop';
  }
  return { action, parameters, motionAction, duration, data };
}
