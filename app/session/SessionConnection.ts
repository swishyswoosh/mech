import type { AppSnapshot, SessionHooks, SessionOptions, ConnectionOwnership } from './types.ts';
import type { SessionBattery } from './SessionBattery.ts';
import type { TelemetryEventStream } from '../../core/telemetryEvents.ts';
import type { SensorSession } from '../../core/sensorSession.ts';
import type { SensorSchemaManager, SensorSchema } from '../../core/sensorSchema.ts';
import { installPlannedSensorSchema } from '../../core/sensorSchema.ts';
import type { BleTransport, Packet } from '../../core/index.ts';
import { decodeNotification, R2Controller } from '../../core/index.ts';
import { captureTelemetryPacket } from '../../core/telemetryEvents.ts';
import { compatibilityProbes } from './compatibility.ts';
import type { CompatibilityReport, TransportConnection } from './types.ts';
/** SessionState owns these live fields; connection lifecycle never copies transport state. */
export interface ConnectionLink {
  controller: R2Controller | undefined;
  focusStop: Promise<void> | undefined;
  stopWork: Promise<void> | undefined;
  stopping: boolean;
  readonly focusPaused: boolean;
  closing: Promise<void>;
  closingControllers: number;
  readonly disconnectStopTimeoutMs: number;
}
export interface ConnectionIdentity {
  droidName: string | undefined;
  droidId: string | undefined;
  droidHardwareId: string | undefined;
  connectionEpoch: number;
  lastAuthorizedId: string | undefined;
}
export interface ConnectionSensors {
  sensorIntent: number;
  readonly sensorSession: SensorSession;
  readonly sensorManager: SensorSchemaManager;
  attitudeEpoch: number | undefined;
  readonly attitudeSchema: SensorSchema;
  readonly telemetry: TelemetryEventStream;
  readonly sessionBattery: SessionBattery;
  adoptBatteryProfilingPolicy(): void;
  bindBatteryProfiling(): void;
  captureProfileResponse(packet: Packet): void;
}
export interface ConnectionSelection {
  readonly options: SessionOptions;
  readonly hooks: SessionHooks;
  lastServices: string[];
  readonly ownership: ConnectionOwnership;
  ownershipIntent: number | undefined;
  chooserOpen: boolean;
  checkIntent(intent: number): void;
  releaseOwnership(intent?: number): void;
}
export interface ConnectionPresentation {
  readonly snapshot: AppSnapshot;
  publish(change: Partial<AppSnapshot>): void;
  recordLifecycle(event: string, detail: string): void;
  cancelLocalSources(): void;
}
export interface ConnectionHost {
  link: ConnectionLink;
  identity: ConnectionIdentity;
  sensors: ConnectionSensors;
  selection: ConnectionSelection;
  presentation: ConnectionPresentation;
}
export class ConnectionLifecycle {
  private host: ConnectionHost;
  constructor(host: ConnectionHost) {
    this.host = host;
  }

  /**
   * Rebind the retained controller only after the existing focus STOP barrier.
   * No initialization, subscription, disconnect, queue reset or state clearing.
   */
  async adoptControllerRuntimePolicy(): Promise<boolean> {
    const controller = this.host.link.controller;
    if (!controller) return false;
    try {
      await this.host.link.focusStop;
      await this.host.link.stopWork;
    } catch {
      return false;
    }
    if (
      this.host.link.controller !== controller ||
      this.host.link.stopping ||
      controller.motionArmed ||
      controller.state !== 'ready' ||
      !['ready', 'paused'].includes(this.host.presentation.snapshot.state)
    )
      return false;
    this.host.sensors.adoptBatteryProfilingPolicy();
    this.host.sensors.bindBatteryProfiling();
    R2Controller.adoptRuntimePolicy(
      controller,
      (packet) => this.captureControllerPacket(controller, packet),
      (packet) => {
        if (this.host.link.controller === controller)
          this.host.sensors.captureProfileResponse(packet);
      },
    );
    this.host.presentation.publish({});
    return true;
  }
  captureControllerPacket(controller: R2Controller, packet: Packet) {
    if (this.host.link.controller !== controller) return;
    this.host.sensors.sessionBattery.notification(packet);
    if (packet.did === 19 && [25, 26].includes(packet.cid))
      this.host.presentation.recordLifecycle(
        packet.cid === 25 ? 'droid-will-sleep' : 'droid-did-sleep',
        `Firmware notification ${packet.did}/${packet.cid}`,
      );
    this.host.selection.hooks.packet?.(packet);
    const { wireLog } = captureTelemetryPacket(
      this.host.sensors.telemetry,
      this.host.sensors.sensorSession,
      packet,
    );
    this.host.presentation.publish({
      sensors: this.host.sensors.sensorSession.snapshot,
      packets: [wireLog, ...this.host.presentation.snapshot.packets].slice(0, 100),
    });
  }
  async connect(services: string[]) {
    this.host.identity.lastAuthorizedId = undefined;
    const intent = ++this.host.sensors.sensorIntent;
    await this.openConnection(services, intent);
  }
  async authorizedDroids() {
    return this.host.selection.options.factory.authorizedDroids?.() ?? [];
  }
  async reconnectDroid(id: string, services: string[]) {
    this.host.identity.lastAuthorizedId = id;
    const intent = ++this.host.sensors.sensorIntent;
    await this.openConnection(services, intent, id);
  }
  async openConnection(services: string[], intent: number, authorizedId?: string) {
    this.host.selection.checkIntent(intent);
    await this.closeConnection(intent);
    this.host.selection.checkIntent(intent);
    const permitted = this.host.selection.options.factory.validateServices?.(services) ?? services;
    this.host.selection.lastServices = permitted;
    this.host.presentation.publish({
      state: 'scanning',
      battery: undefined,
      detail: authorizedId
        ? 'Reconnecting to the selected authorized droid.'
        : 'Choose the intended R2-D2 in Chrome’s Bluetooth chooser.',
    });
    let controller: R2Controller | undefined;
    let restartDisconnect = false;
    let requestedSleepFinished = false;
    let disconnectedDuring: string | undefined;
    let phase = 'Bluetooth selection';
    try {
      await this.host.selection.ownership.acquire();
      if (intent !== this.host.sensors.sensorIntent) {
        this.host.selection.ownership.release();
        this.host.selection.checkIntent(intent);
      }
      this.host.selection.ownershipIntent = intent;
      this.host.selection.chooserOpen = authorizedId === undefined;
      let transport: BleTransport;
      let connection: TransportConnection;
      try {
        const onDisconnect = () => {
          if (!controller || this.host.link.controller !== controller) return;
          this.host.presentation.recordLifecycle(
            'transport-lost',
            `Transport callback during ${phase}`,
          );
          restartDisconnect = controller.state === 'awaiting-restart';
          disconnectedDuring = phase;
          if (!(restartDisconnect && this.host.selection.options.factory.restart))
            this.host.sensors.sensorIntent++;
          this.host.identity.connectionEpoch++;
          if (!(restartDisconnect && this.host.selection.options.factory.restart))
            this.host.selection.releaseOwnership(intent);
          controller.disconnected();
          this.host.sensors.sensorManager.cancel();
          this.host.presentation.publish({
            connectionEpoch: this.host.identity.connectionEpoch,
            sensors: this.host.sensors.sensorSession.snapshot,
            state: 'disconnected',
            battery: undefined,
            detail: requestedSleepFinished
              ? ''
              : restartDisconnect
                ? 'Droid restarted. Choose the droid again to complete initialization.'
                : `Bluetooth disconnected during ${phase}. Droid state unconfirmed; no activity resumes.`,
          });
        };
        connection = await this.host.selection.options.factory.open({
          services: permitted,
          authorizedId,
          onDisconnect,
          check: () => this.host.selection.checkIntent(intent),
          selection: (open) => {
            this.host.selection.chooserOpen = open;
          },
        });
        transport = connection.transport;
        this.host.identity.droidName = connection.name;
        this.host.identity.droidId = connection.id;
        this.host.identity.droidHardwareId = connection.hardwareId;
        this.host.sensors.bindBatteryProfiling();
      } finally {
        this.host.selection.chooserOpen = false;
      }
      if (intent !== this.host.sensors.sensorIntent) {
        await transport.disconnect();
        this.host.selection.checkIntent(intent);
      }
      controller = new R2Controller(transport, {
        onState: (state) => {
          if (this.host.link.controller !== controller) return;
          this.host.selection.hooks.state?.(state);
          if (state !== 'ready') {
            this.host.sensors.sensorSession.reset(
              state === 'sleeping' ? 'stale · droid sleeping' : 'stale · connection unavailable',
            );
          }
          if (state === 'sleeping') {
            this.host.sensors.sensorIntent++;
            this.host.sensors.sensorManager.cancel('stale · droid sleeping');
          }
          this.host.presentation.publish({
            serviceBusy: controller?.serviceTransitionPending ?? false,
            serviceState: controller?.serviceState ?? 'locked',
            sensors: this.host.sensors.sensorSession.snapshot,
            ...(state !== 'ready' ? { battery: undefined } : {}),
            state: state === 'ready' ? 'checking-compatibility' : state,
            detail:
              state === 'ready'
                ? 'Wake response matched. Checking compatibility.'
                : state === 'awaiting-restart'
                  ? 'Application-start requested. Disconnect and choose droid again after restart.'
                  : `Connection: ${state}`,
          });
        },
        onError: (error) => {
          if (this.host.link.controller !== controller) return;
          this.host.presentation.recordLifecycle('controller-error', error.message);
          if (this.host.presentation.snapshot.state === 'failed')
            this.host.presentation.publish({ detail: `Connection failed: ${error.message}` });
        },
        onPacket: (packet) => {
          if (!controller || this.host.link.controller !== controller) return;
          if (
            this.host.presentation.snapshot.state === 'sleep-requested' &&
            decodeNotification(packet)?.type === 'did-sleep'
          )
            requestedSleepFinished = true;
          this.captureControllerPacket(controller, packet);
        },
        onResponse: (packet) => {
          if (this.host.link.controller === controller)
            this.host.sensors.captureProfileResponse(packet);
        },
      });
      this.host.link.controller = controller;
      this.host.selection.hooks.attach?.(controller);
      this.host.presentation.publish({
        connectionEpoch: ++this.host.identity.connectionEpoch,
        unsupportedStopModes: [],
      });
      phase = 'Bluetooth initialization';
      let initialized = await controller.initialize();
      if (initialized === 'awaiting-restart' && this.host.selection.options.factory.restart) {
        await this.host.selection.options.factory.restart(connection!, () =>
          this.host.selection.checkIntent(intent),
        );
        initialized = await controller.initialize();
      }
      if (
        initialized === 'awaiting-restart' &&
        (intent === this.host.sensors.sensorIntent || restartDisconnect)
      )
        throw new Error(
          'Droid restarted or is restarting. Choose the droid again to complete initialization.',
        );
      this.host.selection.checkIntent(intent);
      if (initialized === 'ready') {
        phase = 'compatibility checks';
        const result: CompatibilityReport = this.host.selection.hooks.prepare
          ? await this.host.selection.hooks.prepare(controller, () =>
              this.host.selection.checkIntent(intent),
            )
          : await compatibilityProbes(
              (command) => controller!.probe(command),
              () => this.host.selection.checkIntent(intent),
            );
        this.host.selection.checkIntent(intent);
        if (this.host.selection.options.attitudeTelemetry) {
          // Configure only during an actual new transport connection. Never
          // replace a working connection to obtain a footer reading.
          this.host.sensors.attitudeEpoch = undefined;
          try {
            await installPlannedSensorSchema(async (command) => {
              this.host.selection.checkIntent(intent);
              const reply = await controller!.command(command);
              this.host.selection.checkIntent(intent);
              return reply;
            }, this.host.sensors.attitudeSchema);
            this.host.sensors.attitudeEpoch = this.host.identity.connectionEpoch;
            this.host.sensors.sensorSession.enable(this.host.sensors.attitudeSchema);
          } catch (error) {
            this.host.selection.checkIntent(intent);
            if (controller.state !== 'ready') throw error;
            // Keep the ready connection when optional stream setup fails, but clear
            // the decoder so packets cannot be interpreted with an unconfirmed schema.
            this.host.sensors.attitudeEpoch = undefined;
            this.host.sensors.sensorSession.reset(
              `Attitude readings unavailable: ${String(error)}`,
            );
            result.warnings.push(`Attitude readings unavailable: ${String(error)}`);
          }
        }
        if (this.host.link.focusPaused) await controller.emergencyStop();
        this.host.selection.checkIntent(intent);
        this.host.presentation.publish({
          state: this.host.link.focusPaused ? 'paused' : 'ready',
          battery: result.battery,
          sensors: this.host.sensors.sensorSession.snapshot,
          detail: this.host.link.focusPaused
            ? 'Control paused; Bluetooth retained. Return to Chrome to continue.'
            : (result.detail ??
              (result.warnings.length
                ? `Ready with compatibility warnings: ${result.warnings.join('; ')}`
                : 'Wake and compatibility checks completed. Droid ready.')),
        });
      }
    } catch (error) {
      const failedIntent = this.host.sensors.sensorIntent;
      const ownedController = this.host.link.controller === controller && !!controller;
      let disconnected = !controller && !this.host.link.controller;
      try {
        if (this.host.link.controller === controller && controller) {
          this.host.link.controller = undefined;
          await controller.disconnect();
          disconnected = true;
        } else if (controller) {
          await this.host.link.closing;
        }
      } finally {
        this.host.selection.releaseOwnership(intent);
      }
      if (
        intent === this.host.sensors.sensorIntent ||
        (ownedController &&
          disconnected &&
          failedIntent === this.host.sensors.sensorIntent &&
          !this.host.link.controller)
      )
        this.host.presentation.publish({
          // Confirmed teardown permits offline controls; retained or superseded
          // connections keep their existing failure and ownership state.
          state: disconnected ? 'disconnected' : 'failed',
          detail: String(error),
        });
      if (disconnectedDuring && !restartDisconnect)
        throw new Error(
          `Bluetooth disconnected during ${disconnectedDuring}. ${error instanceof Error ? error.message : String(error)}`,
        );
      throw error;
    }
  }
  async closeConnection(intent: number) {
    // Old STOP completions are fenced by controller identity; they must not
    // suppress a later session's focus-loss safety work.
    this.host.link.focusStop = undefined;
    this.host.link.stopWork = undefined;
    this.host.link.stopping = false;
    this.host.presentation.cancelLocalSources();
    this.host.sensors.sensorSession.reset();
    const controller = this.host.link.controller;
    const ownershipIntent = this.host.selection.ownershipIntent;
    this.host.link.controller = undefined;
    this.host.presentation.publish({
      cockpitReadings: undefined,
      cockpitTelemetryStatus: undefined,
    });
    if (controller) {
      this.host.link.closingControllers++;
      this.host.presentation.publish({ connectionEpoch: ++this.host.identity.connectionEpoch });
    }
    if (controller || ownershipIntent !== undefined)
      this.host.presentation.publish({
        state: 'disconnecting',
        sensors: this.host.sensors.sensorSession.snapshot,
        battery: undefined,
        detail: 'Disconnecting…',
      });
    const closing = this.host.link.closing
      .then(async () => {
        if (controller) {
          // Revoke UI ownership immediately, but retain GATT long enough for priority STOP.
          // Browser suspension/transport failure can prevent delivery; never wait indefinitely.
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            await Promise.race([
              Promise.resolve()
                .then(() => controller.emergencyStop())
                .catch(() => {}),
              new Promise<void>((resolve) => {
                timer = setTimeout(resolve, this.host.link.disconnectStopTimeoutMs);
              }),
            ]);
          } finally {
            clearTimeout(timer);
            await controller.disconnect();
          }
        }
      })
      .finally(() => {
        if (controller) this.host.link.closingControllers--;
        this.host.selection.releaseOwnership(ownershipIntent);
      });
    this.host.link.closing = closing.catch(() => {});
    await closing;
    if (intent === this.host.sensors.sensorIntent)
      this.host.presentation.publish({
        state: 'disconnected',
        sensors: this.host.sensors.sensorSession.snapshot,
        battery: undefined,
        detail: '',
      });
  }
  async disconnect() {
    this.host.presentation.recordLifecycle('disconnect-requested', 'Session disconnect invoked');
    this.host.selection.options.factory.cancel?.();
    this.host.selection.hooks.cancelSources?.();
    this.host.sensors.sensorManager.cancel();
    const intent = ++this.host.sensors.sensorIntent;
    await this.closeConnection(intent);
  }
}
