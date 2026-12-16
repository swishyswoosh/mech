import { useEffect, useState } from 'react';
import type { AppPort, AppSnapshot } from '../session/types.ts';
import { useSensorCapture } from './SensorCapture.tsx';
import { sensorView } from './sensorViews.ts';

import { useSensorExport } from './useSensorExport.ts';
export function useSensorTools({
  snapshot,
  port,
  onRecordingChange,
  onStartSensors,
  onStopSensors,
  registerBack,
  onOpenService,
  visible = true,
}: {
  visible?: boolean;
  snapshot: AppSnapshot;
  port: AppPort;
  onRecordingChange?: (recording: boolean) => void;
  onStartSensors: () => void;
  onStopSensors: () => void;
  registerBack?: (handler: () => boolean) => () => void;
  onOpenService?: () => void;
}) {
  const [visibleInterval, setVisibleInterval] = useState(50);
  const capture = useSensorCapture();
  const { recording } = capture;
  const [subscriptionMessage, setSubscriptionMessage] = useState('');
  const [page, setPage] = useState('Motion');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('accelerometer.x');

  const exporting = useSensorExport({ capture, snapshot, port, onRecordingChange });
  const { confirmDiscard, setConfirmDiscard } = exporting;
  useEffect(
    () =>
      registerBack?.(() => {
        if (confirmDiscard) {
          setConfirmDiscard(false);
          return true;
        }
        if (page === 'Motion') return false;
        setPage('Motion');
        setSelected('accelerometer.x');
        return true;
      }),
    [registerBack, page, confirmDiscard],
  );
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    if (snapshot.demo) return;
    const timer = setInterval(() => setClock(Date.now()), 500);
    return () => clearInterval(timer);
  }, [!!snapshot.demo]);
  const sensors = snapshot.sensors;
  const ready = snapshot.state === 'ready';
  const view = sensorView(page, search);
  const samples = recording.samples;
  const visibleNames = sensorView(page, '').fields.map((field) => field.name);
  const visibleKey = visibleNames.join('|');
  useEffect(() => {
    if (!port.setSensorConsumer) return;
    void port
      .setSensorConsumer(
        'visible',
        visible && visibleNames.length
          ? { fields: visibleNames, intervalMs: visibleInterval }
          : null,
      )
      .catch((error) => setSubscriptionMessage(String(error)));
  }, [port, visible, page, visibleKey, visibleInterval]);
  useEffect(
    () => () => {
      void port.setSensorConsumer?.('visible', null);
    },
    [port],
  );

  const chart = samples.flatMap((sample) =>
    Number.isFinite(sample.values[selected]) ? [sample.values[selected]] : [],
  );
  const min = Math.min(...chart);
  const max = Math.max(...chart);
  const chars = '▁▂▃▄▅▆▇█';
  const spark = chart
    .map(
      (value) =>
        chars[max === min ? 3 : Math.min(7, Math.floor(((value - min) / (max - min)) * 7))],
    )
    .join('');
  const elapsed = samples.length > 1 ? samples[samples.length - 1].at - samples[0].at : 0;

  return {
    snapshot,
    port,
    onRecordingChange,
    onStartSensors,
    onStopSensors,
    onOpenService,
    capture,
    exporting,
    navigation: { page, setPage, search, setSearch, selected, setSelected, view },
    stream: { visibleInterval, setVisibleInterval, subscriptionMessage, sensors, ready, clock },
    chart: { samples, chart, min, max, spark, elapsed },
  };
}
export type SensorToolsModel = ReturnType<typeof useSensorTools>;
