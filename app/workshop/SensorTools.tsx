import { DEFAULT_SENSOR_BUDGET } from '../../core/index.ts';
import { sensorFreshnessMs } from '../../core/sensorSession.ts';
import { useThemedStyles } from '../theme/useColors.ts';
import { DepotDetails } from './CompactLayout.tsx';
import { Text, View } from './primitives.tsx';
import { SensorDetails } from './SensorDetails.tsx';
import { SensorFieldReadings } from './SensorFieldReadings.tsx';
import { SensorRecordingControls } from './SensorRecordingControls.tsx';
import { sensorPages, sensorView } from './sensorViews.ts';

import { makeSensorToolStyles } from './sensorToolStyles.ts';
import { useSensorToolButton } from './useSensorToolButton.tsx';
import type { SensorToolsModel } from './useSensorTools.ts';
export function SensorTools({ model }: { model: SensorToolsModel }) {
  const { recording, recordingSubscriptionMessage } = model.capture;
  const { page, setPage, setSelected, view } = model.navigation;
  const { visibleInterval, setVisibleInterval, subscriptionMessage, sensors, ready, clock } =
    model.stream;
  const { snapshot, port, onStartSensors, onStopSensors, onOpenService } = model;
  const s = useThemedStyles(makeSensorToolStyles);
  const button = useSensorToolButton();
  return (
    <View style={s.card}>
      <DepotDetails title="Stream schema and bandwidth details">
        <Text>
          34 stream slots include physical inputs, estimates and unresolved scalars. Values retain
          raw wire units. Visible and recording requests share one stream. The standard cockpit
          stream changes rate automatically without reconnecting; cockpit uses 1 Hz and this panel
          defaults to 20 Hz. Apply reconnects stopped only to install a different channel schema.
        </Text>
        <Text>
          Static bandwidth budget: {DEFAULT_SENSOR_BUDGET.toLocaleString()} bytes/s · policy
          estimate, not measured throughput. Worst-case escaping, framing and ATT overhead are
          included. Actual delivery is reported from received samples.
        </Text>
      </DepotDetails>
      <View style={s.row}>
        {button(
          'Apply sensor requests (reconnect stopped)',
          onStartSensors,
          !ready || !port.startSensors,
        )}
        {button('Stop sensor stream', onStopSensors, !ready || !port.stopSensors)}
        <Text>Visible rate</Text>
        {[25, 50, 100].map((interval) =>
          button(`${1000 / interval} Hz${visibleInterval === interval ? ' selected' : ''}`, () =>
            setVisibleInterval(interval),
          ),
        )}
      </View>
      <Text>
        {snapshot.sensorPlan
          ? `${snapshot.sensorPlan.fieldNames.length} merged channels · requested ${1000 / snapshot.sensorPlan.requestedIntervalMs} Hz · budgeted ${(1000 / snapshot.sensorPlan.intervalMs).toFixed(1)} Hz${snapshot.sensorPlan.adapted ? ' (bandwidth adapted)' : ''}`
          : 'No channels requested'}
      </Text>
      <Text>
        {snapshot.sensorPlanPending
          ? 'Subscription changes pending: Apply to reconnect stopped and install them.'
          : 'Requested schema matches the installed stream.'}{' '}
        {subscriptionMessage} {recordingSubscriptionMessage}
      </Text>
      <Text>
        {sensors?.status || 'Not streaming'} · invalid samples {sensors?.invalid || 0}
      </Text>
      {sensors?.sampleAt !== undefined && (
        <Text>
          Sample age {Math.max(0, clock - sensors.sampleAt)} ms ·{' '}
          {sensors.status !== 'streaming' ||
          clock - sensors.sampleAt > sensorFreshnessMs(sensors.intervalMs)
            ? 'STALE'
            : 'fresh'}
        </Text>
      )}
      <View style={s.row}>
        {sensorPages.map((name) =>
          button(name, () => {
            setPage(name);
            if (name === 'All Fields') setVisibleInterval(50);
            const first = sensorView(name, '').fields[0];
            if (first) setSelected(first.name);
          }),
        )}
      </View>
      <View testID={`sensor-subpage-${page}`}>
        <Text style={s.title}>{page}</Text>
        <SensorDetails
          page={page}
          snapshot={snapshot}
          port={port}
          clock={clock}
          onOpenService={onOpenService}
        />
        {view.kind === 'fields' && <SensorFieldReadings model={model} />}
        {view.kind === 'events' && (
          <>
            <Text>
              Received packets and events · newest first. Observed event ID gaps:{' '}
              {recording.dropped}. The display retains 100 packets; an active recording captures
              every event from the transport stream.
            </Text>
            <DepotDetails title={`Received packet evidence · ${snapshot.packets.length}`}>
              {snapshot.packets.map((packet, index) => (
                <Text selectable key={index} style={s.packet}>
                  {packet}
                </Text>
              ))}
            </DepotDetails>
          </>
        )}
        {view.kind === 'recording' && <SensorRecordingControls model={model} />}
      </View>
    </View>
  );
}
