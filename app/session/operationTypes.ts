export type OperationState =
  | 'accepted'
  | 'running'
  | 'acknowledged'
  | 'dispatched'
  | 'completed'
  | 'failed'
  | 'skipped'
  | 'expired'
  | 'interrupted'
  | 'cancelled';
