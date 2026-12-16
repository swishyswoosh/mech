import { useState } from 'react';
import { readOptionalPreference } from '../library/optionalPreference.ts';
import type { FineExtrasProps } from './fineControlTypes.ts';
import { useFineMotion } from './useFineMotion.ts';
export function useFineControls(props: FineExtrasProps) {
  const { port, snapshot, execute, executeNativePulse } = props;
  const actions = useFineMotion(props);
  const [headReading, setHeadReading] = useState('Not queried');
  const [legReading, setLegReading] = useState('Not queried');
  const [leg, setLeg] = useState('0');
  const [values, setValues] = useState(Array(8).fill('0') as string[]);
  const [selected, setSelected] = useState(Array(8).fill(true) as boolean[]);
  const [presetRead] = useState(() => readOptionalPreference(port, 'lightPreset', 'light preset'));
  const [presetNameRead] = useState(() =>
    readOptionalPreference(port, 'lightPresetName', 'light preset name'),
  );
  const [preset, setPreset] = useState(() => presetRead.value || '');
  const [presetName, setPresetName] = useState(() => presetNameRead.value || 'My lights');
  const savedPresetName = readOptionalPreference(port, 'lightPresetName', 'light preset name');
  const [heading, setHeading] = useState('0');
  const [driveSpeed, setDriveSpeed] = useState('25');
  const [left, setLeft] = useState('0');
  const [right, setRight] = useState('0');
  const [rawMode0, setRawMode0] = useState('0');
  const [rawMode1, setRawMode1] = useState('0');
  const [raw0, setRaw0] = useState('0');
  const [raw1, setRaw1] = useState('0');
  const [readVolume, setReadVolume] = useState('Not queried');
  return {
    actions,
    environment: { port, snapshot, execute, executeNativePulse },
    readbacks: {
      headReading,
      setHeadReading,
      legReading,
      setLegReading,
      leg,
      setLeg,
      readVolume,
      setReadVolume,
    },
    lights: {
      values,
      setValues,
      selected,
      setSelected,
      presetRead,
      presetNameRead,
      preset,
      setPreset,
      presetName,
      setPresetName,
      savedPresetName,
    },
    drive: {
      heading,
      setHeading,
      driveSpeed,
      setDriveSpeed,
      left,
      setLeft,
      right,
      setRight,
      rawMode0,
      setRawMode0,
      rawMode1,
      setRawMode1,
      raw0,
      setRaw0,
      raw1,
      setRaw1,
    },
  };
}
export type FineControlsModel = ReturnType<typeof useFineControls>;
