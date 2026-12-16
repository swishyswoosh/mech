import { StyleSheet, Platform } from 'react-native';
import type { Palette } from '../theme/appearance.ts';
import { inputTheme } from '../theme/appearance.ts';
export const makeSensorToolStyles = (colors: Palette) => {
  const { inputSurface } = inputTheme(colors);
  return StyleSheet.create({
    card: {
      padding: 10,
      backgroundColor: colors.panel,
      gap: 8,
      borderWidth: 1,
      borderColor: colors.line2,
      borderRadius: 10,
    },
    title: { fontSize: 17, fontWeight: '600' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    reading: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      marginVertical: 2,
      gap: 6,
    },
    packet: { fontFamily: 'monospace', fontSize: 12, marginVertical: 4 },
    input: {
      ...inputSurface,
      minHeight: Platform.OS === 'web' ? 32 : 44,
      borderWidth: 1,
      borderColor: colors.line2,
      padding: 8,
      fontSize: 14,
    },
    button: {
      minHeight: Platform.OS === 'web' ? 32 : 44,
      padding: 8,
      backgroundColor: colors.panelRaised,
      borderRadius: 6,
      justifyContent: 'center',
    },
  });
};
