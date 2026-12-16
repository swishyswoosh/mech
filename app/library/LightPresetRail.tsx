import { View } from 'react-native';
import { DEFAULT_LIGHT_EFFECT } from '../../core/lightEffects.ts';
import { HudButton } from '../components/Hud.tsx';
import { R2Figure } from '../components/R2Figure.tsx';
import { HudText } from '../theme/Theme.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import type { LightPreset } from './lights.ts';
import { lightPreset } from './lights.ts';

import { makeLightStyles } from './lightStyles.ts';
import type { useLightsEditor } from './useLightsEditor.ts';

export function LightPresetRail({ model }: { model: ReturnType<typeof useLightsEditor> }) {
  const { low, narrow } = model.layout;
  const { switching, replaceSelection } = model.navigation;
  const { previewValues, values, change, setSelected } = model.channels;
  const { fresh } = model.presets;
  const { effectSettings, setEffect, setEffectValid } = model.effects;
  const s = useThemedStyles(makeLightStyles);

  return (
    <View
      accessibilityLabel="Built-in light presets"
      style={[
        s.presetRail,
        {
          width: low ? 188 : narrow ? 72 : 144,
          gap: low || narrow ? 4 : 8,
          flexDirection: low ? 'row' : 'column',
        },
      ]}
    >
      <View
        nativeID="light-droid-preview"
        accessibilityLabel="Droid light preview"
        style={{ alignItems: 'center', gap: 4 }}
      >
        {low && (
          <HudText muted style={{ fontSize: 11 }}>
            Presets
          </HudText>
        )}
        <R2Figure
          size={low || narrow ? 52 : 112}
          lights={[
            ...(previewValues ?? values).slice(0, 3),
            (previewValues ?? values)[6],
            ...(previewValues ?? values).slice(3, 6),
            (previewValues ?? values)[7],
          ]}
        />
      </View>
      <View style={{ width: low ? 116 : '100%', gap: 4 }}>
        {!low && (
          <HudText muted style={{ fontSize: 12 }}>
            Presets
          </HudText>
        )}
        <View
          style={{
            flexDirection: low ? 'row' : 'column',
            flexWrap: low ? 'wrap' : 'nowrap',
            gap: 4,
          }}
        >
          {(['Idle', 'Alert', 'Party', 'Off'] as LightPreset[]).map((preset) => (
            <HudButton
              key={preset}
              label={preset}
              style={[
                s.smallButton,
                { width: low ? '48%' : '100%', paddingHorizontal: narrow ? 1 : 4 },
                narrow && { minWidth: 0, minHeight: 28, paddingVertical: 2 },
              ]}
              disabled={switching}
              onPress={() => {
                void replaceSelection(() => {
                  effectSettings.current = { ...DEFAULT_LIGHT_EFFECT };
                  setEffect(effectSettings.current);
                  setEffectValid(true);
                  change(lightPreset(preset), Array(8).fill(true));
                  setSelected(Array(8).fill(true));
                  fresh();
                });
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}
