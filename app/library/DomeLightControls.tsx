import { View } from 'react-native';
import { BrightnessSlider, ColorWheel } from '../components/ColorWheel.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import { colorToChannels } from './lights.ts';

import { makeLightStyles } from './lightStyles.ts';
import type { useLightsEditor } from './useLightsEditor.ts';

const rgb = (values: number[], offset: number) =>
  '#' +
  values
    .slice(offset, offset + 3)
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');

export function DomeLightControls({ model }: { model: ReturnType<typeof useLightsEditor> }) {
  const { low, narrow, chooserSize, stackChooser } = model.layout;
  const { tab } = model.navigation;
  const { values, draftValues, offset, editLights, mask, update } = model.channels;
  const { active } = model.presets;
  const s = useThemedStyles(makeLightStyles);

  return (
    <View
      style={[
        s.chooser,
        {
          flexDirection: stackChooser ? 'column' : 'row',
          gap: low || stackChooser ? 8 : 32,
        },
      ]}
    >
      <ColorWheel
        label={`${active.label} color`}
        value={rgb(values, offset)}
        size={
          low
            ? Math.max(96, Math.min(144, chooserSize.height, chooserSize.width * 0.4))
            : narrow
              ? 112
              : 220
        }
        onChange={(color) =>
          editLights(
            colorToChannels(draftValues.current, tab === 'front' ? 'front' : 'rear', color),
            mask,
          )
        }
      />
      <View
        style={{
          flexDirection: 'column',
          gap: low || narrow ? 4 : 14,
          flex: stackChooser ? undefined : 1,
          width: stackChooser ? '100%' : undefined,
          minWidth: 0,
          maxWidth: 240,
        }}
      >
        {[0, 1, 2].map((channel) => (
          <View key={`${tab}-${channel}`} style={{ minWidth: 0 }}>
            <BrightnessSlider
              compact
              dense={low || stackChooser}
              short={narrow}
              id={`hud-light-${offset + channel}`}
              label={['Red', 'Green', 'Blue'][channel]}
              value={values[offset + channel]}
              onChange={(next) => update(offset + channel, next)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
