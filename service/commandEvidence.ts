import type { Packet } from '../core/protocol.ts';

const byte = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;

/** Local playback completion is distinct from a matching device response. */
export function commandEvidence(value: unknown): { did: number; cid: number; sequence: number } {
  if (!value || typeof value !== 'object') throw Error('Command acknowledgment is missing');
  const { did, cid, seq, flags, error, data } = value as Partial<Packet>;
  if (
    !byte(did) ||
    !byte(cid) ||
    !byte(seq) ||
    !byte(flags) ||
    !(flags & 1) ||
    (error !== undefined && error !== 0) ||
    !(data instanceof Uint8Array)
  )
    throw Error('Command acknowledgment is invalid');
  return { did, cid, sequence: seq };
}
