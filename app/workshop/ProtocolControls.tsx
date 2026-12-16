import { FieldLabel, ThemedTextInput, ActionButton } from '../components/FormControls.tsx';
import { View, Text } from './primitives.tsx';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { makeStyles } from './protocolStyles.ts';
export function ProtocolButton({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  const s = useThemedStyles(makeStyles);

  return (
    <ActionButton
      disabled={disabled}
      onPress={onPress}
      style={[s.button, disabled && { opacity: 0.5 }]}
    >
      <Text style={{ color: colors.text, fontWeight: '600' }}>{title}</Text>
    </ActionButton>
  );
}
export function ProtocolField({
  label,
  value,
  onChange,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  const s = useThemedStyles(makeStyles);

  const id = 'automation-' + label.replace(/\W/g, '');
  return (
    <View style={{ gap: 4, marginVertical: 2, flexGrow: 1, minWidth: 140 }}>
      <FieldLabel id={id}>{label}</FieldLabel>
      <ThemedTextInput
        nativeID={id}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        style={[s.input, multiline && { minHeight: 150, textAlignVertical: 'top' }]}
      />
    </View>
  );
}
