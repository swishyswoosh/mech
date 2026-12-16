import { Platform, Pressable, View } from 'react-native';
import { HudText } from '../theme/Theme.tsx';
import { CockpitStance } from './CockpitStance.tsx';
import type { CockpitSurfaceProps } from './cockpitSurfaceTypes.ts';
import { GearShifter } from './GearShifter.tsx';
import { Icon } from './Icon.tsx';
import { Tooltip } from './Tooltip.tsx';
import type { CockpitLayout } from './useCockpitLayout.ts';
export function CockpitShifter({
  p,
  layout,
}: {
  p: Pick<
    CockpitSurfaceProps,
    | 'ready'
    | 'prefs'
    | 'parked'
    | 'onGear'
    | 'joystick'
    | 'stopping'
    | 'onStop'
    | 'stance'
    | 'pulseBusy'
    | 'onStance'
  >;
  layout: Pick<
    CockpitLayout,
    'low' | 'compact' | 'gearStep' | 'shifterWidth' | 'stopHeight' | 'stanceHeight'
  >;
}) {
  const { low, compact, stopHeight, gearStep, shifterWidth } = layout;
  return (
    <View
      style={{
        width: low ? 136 : compact ? 170 : 180,
        alignItems: 'center',
        gap: low ? 4 : 8,
      }}
    >
      <CockpitStance p={p} layout={layout} />
      <View style={{ alignItems: 'center', gap: low ? 4 : 8 }}>
        <GearShifter
          gear={p.prefs.gear}
          speeds={p.prefs.gearSpeeds}
          parked={!!p.parked}
          ready={p.ready}
          step={gearStep}
          width={shifterWidth}
          compact={low}
          onChange={p.onGear}
          registerCancel={p.joystick.registerCancel}
        />
        <View style={{ alignItems: 'center', gap: 9 }}>
          <Tooltip label={p.stopping ? 'Stopping motion' : 'Stop motion'}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="STOP"
              accessibilityState={{ busy: p.stopping }}
              aria-busy={p.stopping}
              onPress={p.onStop}
              style={({ pressed }) => ({
                width: shifterWidth,
                height: stopHeight,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: '#B82222',
                borderColor: '#FF8686',
                borderWidth: 1,
                borderRadius: 13,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Icon name="stop" color="#FFFFFF" size={p.stopping ? 20 : 28} />
              {p.stopping && (
                <HudText
                  accessibilityLiveRegion="polite"
                  kind="heading"
                  style={{ color: '#FFFFFF', fontSize: low ? 8 : 18, letterSpacing: 1 }}
                >
                  STOPPING
                </HudText>
              )}
            </Pressable>
          </Tooltip>
          {Platform.OS === 'web' && (
            <HudText kind="mono" muted style={{ fontSize: 9, letterSpacing: 1 }}>
              SPACE · ESC · START
            </HudText>
          )}
        </View>
      </View>
    </View>
  );
}
