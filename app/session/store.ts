import type { ActivitySnapshot, AppSnapshot, SafetyState, SessionSnapshot } from './types.ts';
type Details = {
  droidName?: string;
  droidId?: string;
  motionArmed: boolean;
  stopping: boolean;
  wheelsValidated: boolean;
  activity: ActivitySnapshot;
};
function stable<T extends object>(previous: T | undefined, next: T): T {
  return previous &&
    Object.keys(next).every((key) => Object.is(previous[key as keyof T], next[key as keyof T]))
    ? previous
    : next;
}
/** Rebuilds the snapshot while reusing shallow-equal connection, safety, activity and telemetry slices. */
export class SessionStore {
  private snapshot!: SessionSnapshot;
  private listeners = new Set<() => void>();
  constructor(initial: AppSnapshot) {
    this.update(initial, {
      motionArmed: false,
      stopping: false,
      wheelsValidated: false,
      activity: {
        source: null,
        label: '',
        sources: { automation: '', experience: '' },
      },
    });
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  update(app: AppSnapshot, details: Details) {
    const previous = this.snapshot;
    const safety = safetyState(app, details);
    this.snapshot = {
      ...app,
      connection: stable(previous?.connection, {
        state: app.state,
        droidName: details.droidName,
        droidId: details.droidId,
        battery: app.battery,
        epoch: app.connectionEpoch ?? 0,
      }),
      safety: stable(previous?.safety, {
        state: safety,
        motionArmed: details.motionArmed,
        wheelsValidated: details.wheelsValidated,
        canControl: app.state === 'ready' && !details.stopping,
      }),
      activity: stable(previous?.activity, details.activity),
      telemetry: stable(previous?.telemetry, {
        sensors: app.sensors,
        observedDomeAngle: app.sensors?.values.headAngle,
        packets: app.packets,
      }),
    };
    for (const listener of this.listeners) listener();
  }
}

export function safetyState(app: AppSnapshot, details: Details): SafetyState {
  if (app.state === 'failed' || app.stopFailure) return 'failed';
  if (app.state === 'paused') return 'paused';
  if (details.stopping) return 'stopping';
  if (app.state === 'disconnected' || app.state === 'sleeping') return 'disconnected';
  if (app.state !== 'ready') return 'connecting';
  if (details.activity.source && details.activity.source !== 'manual') return 'busy';
  return details.motionArmed ? 'armed' : 'ready-disarmed';
}
