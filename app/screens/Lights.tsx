import { Platform, View } from 'react-native';
import type { Command } from '../../core/index.ts';
import { DomeLightControls } from '../library/DomeLightControls.tsx';
import { FixedLightControls } from '../library/FixedLightControls.tsx';
import { LightEffectRail } from '../library/LightEffectRail.tsx';
import { LightPresetRail } from '../library/LightPresetRail.tsx';
import { makeLightStyles } from '../library/lightStyles.ts';
import { LightTabs } from '../library/LightTabs.tsx';
import { SavedLightPresets } from '../library/SavedLightPresets.tsx';
import { useLightsEditor } from '../library/useLightsEditor.ts';
import type { ControllerSession } from '../session/ControllerSession.ts';
import { useThemedStyles } from '../theme/useColors.ts';
export function Lights({
  session,
  ready,
  execute,
  notify,
}: {
  session: ControllerSession;
  ready: boolean;
  execute: (command: Command) => Promise<unknown>;
  notify: (text: string) => void;
}) {
  const s = useThemedStyles(makeLightStyles);
  const model = useLightsEditor({ session, ready, execute, notify });
  const { low, narrow, setChooserSize } = model.layout;
  const { tab, switching } = model.navigation;
  const { dome } = model.channels;
  const { active } = model.presets;

  return (
    <View nativeID="light-controls-card" style={[s.card, low && { padding: 6, gap: 4 }]}>
      <LightTabs model={model} />
      <View style={s.workbench}>
        {!(narrow && tab === 'presets') && <LightPresetRail model={model} />}
        <View
          nativeID="selected-light-controls"
          accessibilityRole={Platform.OS === 'web' ? ('tabpanel' as never) : undefined}
          accessibilityLabel={`${active.label} controls`}
          pointerEvents={switching ? 'none' : 'auto'}
          style={s.body}
          onLayout={(event) => setChooserSize(event.nativeEvent.layout)}
        >
          {tab === 'presets' ? (
            <SavedLightPresets model={model} />
          ) : dome ? (
            <DomeLightControls model={model} />
          ) : (
            <FixedLightControls model={model} />
          )}
        </View>
        <LightEffectRail model={model} />
      </View>
    </View>
  );
}
