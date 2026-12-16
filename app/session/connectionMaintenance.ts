import { commands } from '../../core/commands.ts';
import type { R2Controller } from '../../core/controller.ts';
import type { TelemetryEventStream } from '../../core/telemetryEvents.ts';
import type { SessionConnectionState, ActivitySnapshot } from './types.ts';

/** SessionState owns lifecycle state; maintenance borrows only these live capabilities. */
export interface MaintenanceHost {
  readonly controller: R2Controller | undefined;
  readonly state: SessionConnectionState;
  maintenanceBusy: boolean;
  readonly stopping: boolean;
  readonly sensorApplying: boolean;
  readonly manualActive: boolean;
  readonly activitySource: ActivitySnapshot['source'];
  readonly lastConnectionReply: { at: number; epoch: number } | undefined;
  readonly connectionEpoch: number;
  readonly telemetry: TelemetryEventStream;
  pollBattery(): Promise<void>;
  recordLifecycle(event: string, detail: string): void;
  stop(preserveConnection: boolean): Promise<void>;
}
export async function maintainConnection(host: MaintenanceHost) {
  const controller = host.controller;
  if (
    host.maintenanceBusy ||
    !controller ||
    controller.state !== 'ready' ||
    !['ready', 'paused'].includes(host.state) ||
    host.stopping ||
    host.sensorApplying ||
    controller.serviceState !== 'locked' ||
    controller.serviceTransitionPending ||
    host.manualActive ||
    host.activitySource
  )
    return;
  host.maintenanceBusy = true;
  const metadata = { type: 'command' as const, did: 16, cid: 0, data: [] as number[] };
  const reply = host.lastConnectionReply;
  const age = reply ? Date.now() - reply.at : Infinity;
  const needsPing = reply?.epoch !== host.connectionEpoch || age < 0 || age >= 30000;
  try {
    if (needsPing) {
      host.telemetry.emit({ ...metadata, phase: 'requested' });
      await controller.command(commands.ping());
      host.telemetry.emit({ ...metadata, phase: 'acknowledged' });
    }
    await host.pollBattery();
  } catch (error) {
    host.telemetry.emit({ ...metadata, phase: 'failed', error: String(error) });
    host.recordLifecycle('keepalive-failed', String(error));
    if (host.controller === controller && host.state === 'failed')
      await host.stop(true).catch(() => {});
  } finally {
    host.maintenanceBusy = false;
  }
}
