import { Platform } from 'react-native';
import { headingCommand, integerValue } from '../../core/controlValues.ts';
import { commands } from '../../core/index.ts';
import { useThemedStyles } from '../theme/useColors.ts';
import { FineControlAction, FineControlField } from './FineControlFields.tsx';
import { makeFineControlStyles } from './fineControlStyles.ts';
import { Text, View } from './primitives.tsx';
import type { FineControlsModel } from './useFineControls.ts';
export function FineDriveControls({ model }: { model: FineControlsModel }) {
  const { executeNativePulse } = model.environment;
  const { ready, send, pulse } = model.actions;
  const {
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
  } = model.drive;
  const s = useThemedStyles(makeFineControlStyles);
  return (
    <>
      <Text>
        {Platform.OS === 'android'
          ? executeNativePulse
            ? 'Native fixed 200 ms deadline with a mode-matched zero; ACK and physical stop remain unconfirmed.'
            : 'Advanced pulses are disabled: this build lacks the independent native deadline API. Use the accessible capped tank pulses.'
          : 'Each command is a supervised 200 ms pulse followed by drive release.'}{' '}
        Advanced commands retain the explicit full byte range (0–255), separately from the
        accessible pulse 25% cap. Numeric wheel association requires physical validation. Heading is
        a droid reference, not compass north.
      </Text>
      <View style={s.row}>
        <FineControlField
          label="Advanced drive speed byte"
          value={driveSpeed}
          set={setDriveSpeed}
        />
        <FineControlField label="Advanced heading degrees" value={heading} set={setHeading} />
        <FineControlAction
          title="Pulse drive with heading"
          disabled={!ready || (Platform.OS === 'android' && !executeNativePulse)}
          run={() => pulse(() => headingCommand(driveSpeed, heading))}
        />
        <FineControlAction
          title="Reset yaw reference"
          disabled={!ready}
          run={() => send(commands.resetYaw)}
        />
      </View>
      <View style={s.row}>
        <FineControlField label="Tank channel 0 signed byte" value={left} set={setLeft} />
        <FineControlField label="Tank channel 1 signed byte" value={right} set={setRight} />
        <FineControlAction
          title="Pulse tank demands"
          disabled={!ready || (Platform.OS === 'android' && !executeNativePulse)}
          run={() =>
            pulse(() => {
              const a = integerValue(left, -255, 255);
              const b = integerValue(right, -255, 255);
              return commands.tank(Math.abs(a), Math.abs(b), (a < 0 ? 8 : 0) | (b < 0 ? 16 : 0));
            })
          }
        />
      </View>
      <View style={s.row}>
        <FineControlField
          label="Raw motor channel 0 mode (0–2)"
          value={rawMode0}
          set={setRawMode0}
        />
        <FineControlField label="Raw motor channel 0 speed byte" value={raw0} set={setRaw0} />
        <FineControlField
          label="Raw motor channel 1 mode (0–2)"
          value={rawMode1}
          set={setRawMode1}
        />
        <FineControlField label="Raw motor channel 1 speed byte" value={raw1} set={setRaw1} />
        <FineControlAction
          title="Pulse raw motors"
          disabled={!ready || (Platform.OS === 'android' && !executeNativePulse)}
          run={() =>
            pulse(() =>
              commands.rawMotors(
                integerValue(rawMode0, 0, 2),
                integerValue(raw0, 0, 255),
                integerValue(rawMode1, 0, 2),
                integerValue(raw1, 0, 255),
              ),
            )
          }
        />
      </View>
      <Text>
        Mode bytes retain decoded numeric semantics. Stabilization and locator flags require vetted
        capability support.
      </Text>
    </>
  );
}
