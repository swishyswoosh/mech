import type { AppPort, AppSnapshot } from '../session/types.ts';
import type { AutomationOwnerPanel } from '../session/runningSources.ts';
export type AutomationPanelProps = {
  kind: 'sequences' | 'patrol';
  port: AppPort;
  snapshot: AppSnapshot;
  stopToken: number;
  onRunning: (s: string, owner?: AutomationOwnerPanel) => void;
  onMessage: (s: string) => void;
  registerCancel?: (cancel: () => void) => () => void;
  beforeStart?: (owner?: AutomationOwnerPanel) => Promise<void>;
};
