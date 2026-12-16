import { FieldLabel, ThemedTextInput } from '../components/FormControls.tsx';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import type { Palette } from '../theme/appearance.ts';
import { inputTheme } from '../theme/appearance.ts';
import React from 'react';
import { TextInput, Platform, View, StyleSheet } from 'react-native';
import type { TextInputProps } from 'react-native';
export function LibraryField({
  id,
  label,
  compact = false,
  hideLabel = false,
  ...props
}: TextInputProps & { id: string; label: string; compact?: boolean; hideLabel?: boolean }) {
  const input = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const colors = useColors();
  const s = useThemedStyles(makeStyles);

  return (
    <View style={{ gap: compact ? 4 : 6, flexGrow: Platform.OS === 'web' ? 1 : 0, minWidth: 0 }}>
      {!hideLabel && (
        <FieldLabel
          id={id}
          webStyle={{ color: colors.text, fontFamily: 'Inter', fontSize: compact ? 12 : 15 }}
          onPress={() => input.current?.focus()}
          style={compact ? { fontSize: 12 } : undefined}
        >
          {label}
        </FieldLabel>
      )}
      <ThemedTextInput
        ref={input}
        {...props}
        nativeID={id}
        accessibilityLabel={label}
        style={[
          s.input,
          compact && { minHeight: 36, height: 36, padding: 6, fontSize: 14 },
          props.style,
        ]}
      />
    </View>
  );
}
const makeStyles = (colors: Palette) => {
  const { inputSurface } = inputTheme(colors);
  return StyleSheet.create({
    input: {
      ...inputSurface,
      borderColor: colors.line2,
      borderWidth: 1,
      borderRadius: 4,
      minHeight: 56,
      padding: 12,
      fontSize: 16,
    },
  });
};
