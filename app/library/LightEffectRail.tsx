import { ScrollView } from 'react-native';
import { LightEffectControls } from '../components/LightEffectControls.tsx';
import { useColors } from '../theme/useColors.ts';

import type { useLightsEditor } from './useLightsEditor.ts';

export function LightEffectRail({ model }: { model: ReturnType<typeof useLightsEditor> }) {
  const { low, narrow } = model.layout;
  const { switching, replaceSelection } = model.navigation;
  const { mask } = model.channels;
  const { setEffectValid, effect, changeEffect, effectActive, startEffect } = model.effects;
  const colors = useColors();

  return (
    <ScrollView
      nativeID="light-effect-rail"
      accessibilityLabel="Light timing effects"
      style={{
        width: narrow ? 108 : low ? 132 : 156,
        flexGrow: 0,
        flexShrink: 0,
        minHeight: 0,
        borderLeftWidth: 1,
        borderLeftColor: colors.line,
      }}
      contentContainerStyle={{ paddingLeft: 8, gap: 4 }}
      keyboardShouldPersistTaps="handled"
    >
      <LightEffectControls
        value={effect}
        onChange={changeEffect}
        onValidityChange={setEffectValid}
        active={effectActive}
        onStart={startEffect}
        onStop={() => {
          void replaceSelection(() => {});
        }}
        disabled={switching || !mask.some(Boolean)}
        dense={low || narrow}
      />
    </ScrollView>
  );
}
