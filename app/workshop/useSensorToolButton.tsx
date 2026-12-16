import { Pressable } from 'react-native';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { depotActionLabel } from './actionLabels.ts';
import { Text } from './primitives.tsx';

import { makeSensorToolStyles } from './sensorToolStyles.ts';
export function useSensorToolButton() {
  const colors = useColors();
  const s = useThemedStyles(makeSensorToolStyles);
  const button = (title: string, run: () => void, disabled = false) => (
    <Pressable
      key={title}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled, selected: / selected$/.test(title) }}
      onPress={run}
      style={[
        s.button,
        / selected$/.test(title) && { borderWidth: 1, borderColor: colors.primary },
        disabled && { opacity: 0.55 },
      ]}
    >
      <Text style={{ color: colors.text }}>{depotActionLabel(title)}</Text>
    </Pressable>
  );

  return button;
}
