import { Pressable, View } from 'react-native';
import { HudText } from '../theme/Theme.tsx';
import { useColors } from '../theme/useColors.ts';
import type { CockpitSurfaceProps } from './cockpitSurfaceTypes.ts';
import { Joystick } from './Joystick.tsx';
import type { CockpitLayout } from './useCockpitLayout.ts';
export function CockpitDrive({
  p,
  layout,
}: {
  p: Pick<
    CockpitSurfaceProps,
    'parked' | 'prefs' | 'ready' | 'pulseBusy' | 'onWheelCheck' | 'heading' | 'joystick'
  >;
  layout: Pick<CockpitLayout, 'low' | 'compact' | 'stickSize' | 'setDriveWidth'>;
}) {
  const { low, compact, stickSize, setDriveWidth } = layout;
  const colors = useColors();
  return (
    <View
      onLayout={(event) => setDriveWidth(event.nativeEvent.layout.width)}
      style={{
        flex: 1,
        minWidth: 0,
        alignSelf: 'stretch',
        justifyContent: 'space-between',
        gap: compact ? 2 : 16,
      }}
    >
      {!low && (
        <HudText kind="mono" muted style={{ fontSize: 10, letterSpacing: 1.6, paddingLeft: 10 }}>
          DRIVE · DRAG JOYSTICK
        </HudText>
      )}
      <View style={{ position: 'relative', justifyContent: 'center' }}>
        <Joystick {...p.joystick} size={stickSize} />
      </View>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: 10,
          gap: 8,
        }}
      >
        <HudText kind="mono" muted style={{ fontSize: 10 }}>
          {p.parked ? 'PARK' : 'CAP'}{' '}
          <HudText kind="mono" style={{ fontSize: 11 }}>
            {p.parked ? '' : `${p.prefs.gearSpeeds[p.prefs.gear]}%`}
          </HudText>
        </HudText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Calibrate wheels"
          accessibilityHint="Optional wheel direction calibration"
          disabled={!p.ready || p.pulseBusy || p.parked}
          onPress={p.onWheelCheck}
          style={{
            minHeight: low ? 24 : 32,
            paddingHorizontal: 6,
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: colors.line2,
            borderRadius: 5,
            backgroundColor: colors.panel,
            opacity: !p.ready || p.pulseBusy ? 0.45 : 1,
          }}
        >
          <HudText kind="mono" muted style={{ fontSize: 9 }}>
            CALIBRATE WHEELS
          </HudText>
        </Pressable>
        <HudText kind="mono" muted style={{ fontSize: 10 }}>
          HDG{' '}
          <HudText kind="mono" style={{ fontSize: 11 }}>
            {p.heading === undefined ? '—' : `${Math.round(p.heading)}°`}
          </HudText>
        </HudText>
        {!compact && (
          <HudText kind="mono" muted style={{ fontSize: 10 }}>
            RELEASE TO STOP
          </HudText>
        )}
      </View>
    </View>
  );
}
