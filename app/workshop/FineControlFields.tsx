import { ActionButton, FieldLabel, ThemedTextInput } from '../components/FormControls.tsx';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { depotActionLabel } from './actionLabels.ts';
import { makeFineControlStyles as makeStyles } from './fineControlStyles.ts';
import { Text, View } from './primitives.tsx';
export function FineControlField({
  label,
  value,
  set,
  shortLabel,
}: {
  label: string;
  shortLabel?: string;
  value: string;
  set: (v: string) => void;
}) {
  const s = useThemedStyles(makeStyles);

  const id = `extra-${label.replace(/\W/g, '')}`;
  return (
    <View
      style={[s.field, shortLabel ? { flexBasis: 'auto', flexGrow: 0, minWidth: 0 } : undefined]}
    >
      <FieldLabel id={id} webStyle={{ fontSize: 12 }}>
        {shortLabel ?? label}
      </FieldLabel>
      <ThemedTextInput
        nativeID={id}
        accessibilityLabel={label}
        value={value}
        onChangeText={set}
        style={s.input}
      />
    </View>
  );
}
export function FineControlAction({
  title,
  run,
  text = title,
  disabled = false,
}: {
  title: string;
  text?: string;
  run: () => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  const s = useThemedStyles(makeStyles);

  return (
    <ActionButton
      accessibilityLabel={title}
      disabled={disabled}
      onPress={run}
      style={[s.button, disabled && { opacity: 0.55 }]}
    >
      <Text style={{ color: colors.text, fontSize: 13 }}>{depotActionLabel(text)}</Text>
    </ActionButton>
  );
}
