import { Platform, Pressable } from 'react-native';
import { streamFields } from '../../core/index.ts';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { DepotDetails } from './CompactLayout.tsx';
import { Text, View } from './primitives.tsx';

import { makeSensorToolStyles } from './sensorToolStyles.ts';
import { useSensorToolButton } from './useSensorToolButton.tsx';
import type { SensorToolsModel } from './useSensorTools.ts';
export function SensorRecordingControls({ model }: { model: SensorToolsModel }) {
  const {
    recording,
    recordingFields,
    setRecordingFields,
    recordingInterval,
    setRecordingInterval,
    refresh,
  } = model.capture;
  const {
    exportParts,
    exportIndex,
    exportMessage,
    exportBusy,
    confirmDiscard,
    setConfirmDiscard,
    prepareExport,
    savePart,
    startRecording,
  } = model.exporting;
  const { port, onRecordingChange } = model;
  const colors = useColors();
  const s = useThemedStyles(makeSensorToolStyles);
  const button = useSensorToolButton();
  return (
    <>
      <Text>Recording channel selection · {recordingFields.length} fields</Text>
      <View style={s.row}>
        {button(
          'Select all recording fields',
          () => setRecordingFields(streamFields.map((field) => field.name)),
          recording.recording,
        )}
        {button(
          'Record accelerometer XYZ',
          () => setRecordingFields(['accelerometer.x', 'accelerometer.y', 'accelerometer.z']),
          recording.recording,
        )}
      </View>
      <DepotDetails title={`Choose recording fields · ${recordingFields.length} selected`}>
        <View style={s.row}>
          {streamFields.map((field) => (
            <Pressable
              key={field.name}
              accessibilityRole="checkbox"
              accessibilityState={{
                checked: recordingFields.includes(field.name),
                disabled: recording.recording,
              }}
              disabled={recording.recording}
              onPress={() =>
                setRecordingFields((current) =>
                  current.includes(field.name)
                    ? current.filter((name) => name !== field.name)
                    : [...current, field.name],
                )
              }
              style={s.button}
            >
              <Text style={{ color: colors.text }}>
                {recordingFields.includes(field.name) ? '☑' : '☐'} {field.name}
              </Text>
            </Pressable>
          ))}
        </View>
      </DepotDetails>
      <Text>Recording requested rate</Text>
      <View style={s.row}>
        {[25, 50, 100].map((interval) =>
          button(
            `${1000 / interval} Hz${recordingInterval === interval ? ' selected' : ''}`,
            () => setRecordingInterval(interval),
            recording.recording,
          ),
        )}
      </View>
      <Text>
        Start recording, then Apply sensor requests to install its channels. Recording selection and
        requested rate stay fixed during a recording. Raw packet evidence preserves every received
        channel; interpreted samples use the selected recording fields.
      </Text>
      <Text>
        {recording.recording ? 'Recording locally' : 'Recording stopped'} ·{' '}
        {recording.records.length} records · dropped event IDs {recording.dropped}
      </Text>
      {button(
        recording.recording ? 'Stop local recording' : 'Start new local recording',
        () => {
          if (recording.recording) {
            recording.stop();
            onRecordingChange?.(false);
            refresh((value) => value + 1);
          } else startRecording();
        },
        !port.subscribeEvents || exportBusy || !recordingFields.length,
      )}
      {confirmDiscard && (
        <View style={s.reading}>
          <Text>
            This recording has unsaved records. Starting another recording discards the current
            in-memory session. Saved files and any prepared export snapshot remain available.
          </Text>
          {button(
            'Discard unsaved recording and start new',
            () => startRecording(true),
            exportBusy,
          )}
          {button('Keep current recording', () => setConfirmDiscard(false))}
        </View>
      )}
      {!port.subscribeEvents && (
        <Text>
          Recording unavailable: this connection does not expose a transport event stream.
        </Text>
      )}
      {button('Prepare recording export', prepareExport, exportBusy || !recording.records.length)}
      <Text accessibilityLiveRegion="polite">{exportMessage}</Text>
      {exportParts.length > 0 && (
        <Text>
          Prepared snapshot: {exportParts.length} parts · largest file{' '}
          {Math.max(...exportParts.map((part) => part.bytes)).toLocaleString()} UTF-8 bytes. Each
          JSON file includes its part number, total count, original record range, schema and event
          IDs. Capture may continue; newly received events are excluded from this prepared snapshot.
        </Text>
      )}
      {exportParts[exportIndex] && (
        <>
          <Text>
            Ready to save: {exportParts[exportIndex].name} ·{' '}
            {exportParts[exportIndex].bytes.toLocaleString()} bytes
          </Text>
          {button(
            `Save recording part ${exportIndex + 1} of ${exportParts.length}`,
            savePart,
            exportBusy || (!port.exportLocalJson && Platform.OS !== 'web'),
          )}
        </>
      )}
      <Text>
        Exports use compact JSON and a 2,000,000 UTF-8 byte limit per file. Long sessions split
        without dropping records. Each Android save opens the system document picker; choose the
        destination or cancel. Canceling leaves the same part ready to retry.
      </Text>
      <Text>
        Start the sensor stream separately. Recording remains active when you change panels. It
        captures each received packet, accepted sample, command metadata, stream schema/status and
        connection change with a monotonic event ID. Keep the app in the foreground.
      </Text>
    </>
  );
}
