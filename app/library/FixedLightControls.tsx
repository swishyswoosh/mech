import { View } from 'react-native';
import { BrightnessSlider } from '../components/ColorWheel.tsx';
import { HudText } from '../theme/Theme.tsx';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { makeLightStyles } from './lightStyles.ts';
import type { useLightsEditor } from './useLightsEditor.ts';
export function FixedLightControls({ model }: { model: ReturnType<typeof useLightsEditor> }) {
  const colors = useColors();
  const s = useThemedStyles(makeLightStyles);
  const { low } = model.layout;
  const { tab } = model.navigation;
  const { values, update, fixedIndex, readout } = model.channels;
  const { active } = model.presets;
  return low ? (
    <View style={{ gap: 4, width: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 56,
            height: 36,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: colors.line2,
            backgroundColor: tab === 'front-readout' ? '#3388FF' : '#FFFFFF',
            opacity: 0.15 + (0.85 * values[fixedIndex]) / 255,
          }}
        />
        <View style={{ flex: 1 }}>
          <BrightnessSlider
            compact
            id={`hud-light-${fixedIndex}`}
            label={`${active.label} brightness`}
            value={values[fixedIndex]}
            onChange={(next) => update(fixedIndex, next)}
          />
        </View>
      </View>
      <HudText muted style={{ fontSize: 10 }}>
        {readout
          ? 'Front and rear readouts share brightness. Front blue; rear white.'
          : 'White projector · brightness only.'}
      </HudText>
    </View>
  ) : (
    <View style={s.fixed}>
      <View
        style={{
          width: 112,
          height: 64,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: colors.line2,
          backgroundColor: tab === 'front-readout' ? '#3388FF' : '#FFFFFF',
          opacity: 0.15 + (0.85 * values[fixedIndex]) / 255,
        }}
      />
      <HudText kind="heading">{active.label}</HudText>
      <View style={{ width: '100%', maxWidth: 360 }}>
        <BrightnessSlider
          compact
          id={`hud-light-${fixedIndex}`}
          label={`${active.label} brightness`}
          value={values[fixedIndex]}
          onChange={(next) => update(fixedIndex, next)}
        />
      </View>
      <HudText muted style={{ textAlign: 'center' }}>
        {readout
          ? 'Front and rear readouts share brightness. Front is blue; rear is white.'
          : 'White light · brightness control only.'}
      </HudText>
    </View>
  );
}
