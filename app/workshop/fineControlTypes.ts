import type { Command } from '../../core/index.ts';
import type { ManualMotionLease } from '../session/ManualMotion.ts';
import type { AppPort, AppSnapshot } from '../session/types.ts';
export type FineExtrasProps = {
  page: string;
  port: AppPort;
  snapshot: AppSnapshot;
  execute: (c: Command) => Promise<unknown>;
  onMessage: (m: string) => void;
  registerCancel?: (cancel: () => void) => () => void;
  beforeManualInput?: () => void;
  manualMotion: ManualMotionLease;
  executeNativePulse?: (command: Command) => Promise<void>;
};
export interface FineLightPreset {
  values: string[];
  selected: boolean[];
}
