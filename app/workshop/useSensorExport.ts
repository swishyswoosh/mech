import { useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { AppPort, AppSnapshot } from '../session/types.ts';
import type { useSensorCapture } from './SensorCapture.tsx';
import type { SavedSensorCapture, SensorExportPart } from './sensorExport.ts';
import {
  prepareSensorExports,
  saveSensorExportPart,
  startSensorRecording,
} from './sensorExport.ts';

export function useSensorExport({
  capture,
  snapshot,
  port,
  onRecordingChange,
}: {
  capture: ReturnType<typeof useSensorCapture>;
  snapshot: AppSnapshot;
  port: AppPort;
  onRecordingChange?: (recording: boolean) => void;
}) {
  const { recording, recordingFields, recordingInterval, refresh } = capture;
  const [exportParts, setExportParts] = useState<SensorExportPart[]>([]);
  const [exportIndex, setExportIndex] = useState(0);
  const [exportMessage, setExportMessage] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const saving = useRef(false);
  const exportSnapshot = useRef<SavedSensorCapture | undefined>(undefined);
  const savedCapture = useRef<SavedSensorCapture | undefined>(undefined);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const prepareExport = () => {
    if (saving.current) return;
    try {
      const parts = prepareSensorExports(recording);
      exportSnapshot.current = {
        records: recording.records,
        count: recording.records.length,
      };
      setExportParts(parts);
      setExportIndex(0);
      setExportMessage(
        `Prepared ${parts.length} JSON ${parts.length === 1 ? 'file' : 'files'} from ${recording.records.length} records. Review the snapshot details, then save each part explicitly.`,
      );
    } catch (error) {
      setExportParts([]);
      setExportMessage(error instanceof Error ? error.message : String(error));
    }
  };
  const savePart = () => {
    if (saving.current || !exportParts[exportIndex]) return;
    saving.current = true;
    setExportBusy(true);
    const part = exportParts[exportIndex];
    const index = exportIndex;
    void (async () => {
      try {
        await saveSensorExportPart(part, async (name, text) => {
          if (port.exportLocalJson) {
            await port.exportLocalJson(name, text);
            return;
          }
          if (Platform.OS !== 'web')
            throw new Error('System Save As is unavailable on this device. No file was written.');
          const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = name;
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 0);
        });
        if (port.exportLocalJson && index + 1 === exportParts.length)
          savedCapture.current = exportSnapshot.current;
        setExportIndex(index + 1);
        setExportMessage(
          `${port.exportLocalJson ? 'Saved' : 'Download requested for'} part ${index + 1} of ${exportParts.length}.${index + 1 < exportParts.length ? ' Save the next part explicitly to preserve the whole snapshot.' : ' All snapshot parts have been exported.'}`,
        );
      } catch (error) {
        setExportMessage(
          `${error instanceof Error ? error.message : String(error)} Part ${index + 1} remains ready to retry; the recording is unchanged.`,
        );
      } finally {
        saving.current = false;
        setExportBusy(false);
      }
    })();
  };
  const startRecording = (allowDiscard = false) => {
    if (!startSensorRecording(recording, snapshot.state, allowDiscard, savedCapture.current)) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    recording.markSelection(recordingFields, recordingInterval);
    onRecordingChange?.(true);
    refresh((value) => value + 1);
  };

  return {
    exportParts,
    exportIndex,
    exportMessage,
    exportBusy,
    confirmDiscard,
    setConfirmDiscard,
    prepareExport,
    savePart,
    startRecording,
  };
}
