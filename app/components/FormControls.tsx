import React from 'react';
import { Platform, Pressable, TextInput } from 'react-native';
import type { PressableProps, TextInputProps, TextProps } from 'react-native';
import { HudText } from '../theme/Theme.tsx';
import { useColors } from '../theme/useColors.ts';
import { inputTheme } from '../theme/appearance.ts';

export function FieldLabel({
  id,
  children,
  webStyle,
  ...nativeProps
}: TextProps & {
  id: string;
  webStyle?: React.CSSProperties;
}) {
  if (Platform.OS === 'web') {
    return React.createElement(
      'label',
      { htmlFor: id, ...(webStyle ? { style: webStyle } : {}) },
      children,
    );
  }
  return <HudText {...nativeProps}>{children}</HudText>;
}

export function ThemedTextInput({
  ref,
  ...props
}: TextInputProps & {
  ref?: React.Ref<React.ComponentRef<typeof TextInput>>;
}) {
  const { inputPalette } = inputTheme(useColors());
  return (
    <TextInput
      ref={ref}
      {...props}
      cursorColor={inputPalette.caret}
      selectionColor={inputPalette.selection}
      placeholderTextColor={inputPalette.placeholder}
    />
  );
}

export function ActionButton({ disabled = false, ...props }: PressableProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ ...props.accessibilityState, disabled }}
    />
  );
}
