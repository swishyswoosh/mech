import React from 'react';
import { Platform, TextInput } from 'react-native';
import { inputTheme } from '../theme/appearance.ts';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { DepotDetails } from './CompactLayout.tsx';
import { PoseTracePanel } from './PoseTracePanel.tsx';
import { Text, View } from './primitives.tsx';

import { makeSensorToolStyles } from './sensorToolStyles.ts';
import { useSensorToolButton } from './useSensorToolButton.tsx';
import type { SensorToolsModel } from './useSensorTools.ts';
export function SensorFieldReadings({ model }: { model: SensorToolsModel }) {
  const { recording, trace, refresh } = model.capture;
  const { page, search, setSearch, selected, setSelected, view } = model.navigation;
  const { sensors } = model.stream;
  const { samples, chart, min, max, spark, elapsed } = model.chart;
  const colors = useColors();
  const s = useThemedStyles(makeSensorToolStyles);
  const { inputPalette } = inputTheme(colors);
  const button = useSensorToolButton();
  return (
    <>
      {page === 'All Fields' && (
        <View>
          <>
            {Platform.OS === 'web' ? (
              React.createElement('label', { htmlFor: 'sensor-search' }, 'Search sensor fields')
            ) : (
              <Text>Search sensor fields</Text>
            )}
          </>
          <TextInput
            cursorColor={inputPalette.caret}
            selectionColor={inputPalette.selection}
            placeholderTextColor={inputPalette.placeholder}
            nativeID="sensor-search"
            accessibilityLabel="Search sensor fields"
            value={search}
            onChangeText={setSearch}
            style={s.input}
          />
        </View>
      )}
      {view.fields.map((field) => (
        <View key={field.name} style={s.reading}>
          <Text selectable style={{ flex: 1, minWidth: 180 }}>
            {field.name}: {sensors?.values[field.name] ?? '—'} raw
            {/^(locator|velocity)\./.test(field.name) && sensors?.values[field.name] !== undefined
              ? ` · APK scale ${sensors.values[field.name] * 100}`
              : ''}
          </Text>
          {button(`Chart ${field.name}`, () => setSelected(field.name))}
        </View>
      ))}
      <DepotDetails title="Sensor field masks">
        {view.fields.map((field) => (
          <Text key={field.name} selectable>
            {field.name} · {field.set} bit {field.bit} · mask 0x
            {(2 ** field.bit).toString(16)}
          </Text>
        ))}
      </DepotDetails>
      <Text>
        {selected} · last {chart.length} accepted samples · raw wire scale
      </Text>
      <Text selectable style={{ fontFamily: 'monospace', fontSize: 18 }}>
        {spark || 'Awaiting samples'}
      </Text>
      {chart.length > 0 && (
        <Text>
          Range {min} to {max} · observed rate{' '}
          {elapsed > 0 ? (((samples.length - 1) * 1000) / elapsed).toFixed(1) : '—'} Hz
        </Text>
      )}
      {page === 'Articulation' && (
        <Text>
          Explicit dome and shoulder cam angle queries remain in Fine Control → Dome &amp; Stance.
        </Text>
      )}

      {page === 'Pose & Odometry' && (
        <PoseTracePanel
          trace={trace}
          onReset={() => {
            const at = Date.now();
            const origin = trace.resetOrigin(at);
            recording.markLocalOrigin(origin, at);
            refresh((value) => value + 1);
          }}
        />
      )}
    </>
  );
}
