import { useThemedStyles } from '../theme/useColors.ts';
import { FineAudioControls } from './FineAudioControls.tsx';
import { makeFineControlStyles } from './fineControlStyles.ts';
import type { FineExtrasProps } from './fineControlTypes.ts';
import { FineDriveControls } from './FineDriveControls.tsx';
import { FineLightControls } from './FineLightControls.tsx';
import { FineStanceControls } from './FineStanceControls.tsx';
import { Text, View } from './primitives.tsx';
import { useFineControls } from './useFineControls.ts';
export function FineExtras(props: FineExtrasProps) {
  const { page } = props;
  const model = useFineControls(props);
  const { presetRead, savedPresetName } = model.lights;
  const s = useThemedStyles(makeFineControlStyles);
  return (
    <View style={s.card}>
      {!!(presetRead.error || savedPresetName.error) && (
        <Text accessibilityRole="alert">{presetRead.error || savedPresetName.error}</Text>
      )}
      {page === 'Dome & Stance' && <FineStanceControls model={model} />}
      {page === 'Lights' && <FineLightControls model={model} />}
      {page === 'Audio' && <FineAudioControls model={model} />}
      {page === 'Drive' && <FineDriveControls model={model} />}
      {page === 'Modes' && (
        <Text>
          These switches show requested settings. Mode readbacks and notification registrations are
          in Events & modes; support depends on the connected firmware.
        </Text>
      )}
    </View>
  );
}
