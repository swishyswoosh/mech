import { Pressable, View } from 'react-native';
import { HudText } from '../theme/Theme.tsx';
import { useColors } from '../theme/useColors.ts';
import type { CockpitSurfaceProps } from './cockpitSurfaceTypes.ts';
import type { CockpitLayout } from './useCockpitLayout.ts';
export function CockpitStance({
  p,
  layout,
}: {
  p: Pick<CockpitSurfaceProps, 'stance' | 'ready' | 'pulseBusy' | 'onStance'>;
  layout: Pick<CockpitLayout, 'low' | 'compact' | 'stanceHeight'>;
}) {
  const { low, compact, stanceHeight } = layout;
  const colors = useColors();
  return (
    <View
      style={{
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 10,
        overflow: 'hidden',
        alignSelf: 'center',
        backgroundColor: colors.bg,
      }}
    >
      {(['waddle'] as const).map((s) => (
        <Pressable
          key={s}
          accessibilityRole="button"
          accessibilityLabel={'Waddle stance'}
          accessibilityState={{
            selected: s === p.stance,
            disabled: !p.ready || p.pulseBusy,
          }}
          disabled={!p.ready || p.pulseBusy}
          onPress={() => p.onStance(s)}
          style={({ pressed }) => ({
            minWidth: low ? 40 : 56,
            minHeight: stanceHeight,
            paddingHorizontal: low ? 6 : compact ? 10 : 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: s === p.stance ? colors.primary : 'transparent',
            borderRightWidth: 0,
            borderColor: colors.line,
            opacity: pressed ? 0.65 : !p.ready || p.pulseBusy ? 0.5 : 1,
          })}
        >
          <HudText
            kind="heading"
            style={{
              fontSize: low ? 10 : compact ? 12 : 14,
              letterSpacing: low ? 0.5 : 1,
              color: s === p.stance ? colors.onPrimary : colors.textMuted,
            }}
          >
            WADDLE
          </HudText>
        </Pressable>
      ))}
    </View>
  );
}
