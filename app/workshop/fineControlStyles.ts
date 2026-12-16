import { Platform, StyleSheet } from 'react-native';
import type { Palette } from '../theme/appearance.ts';
import { inputTheme } from '../theme/appearance.ts';
export const makeFineControlStyles = (colors: Palette) => {
  const { inputSurface } = inputTheme(colors);
  return StyleSheet.create({
    card: {
      backgroundColor: colors.panel,
      padding: 10,
      gap: 8,
      borderWidth: 1,
      borderColor: colors.line2,
      borderRadius: 10,
    },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    readback: { flexBasis: 260, flexGrow: 1 },
    field: { gap: 4, flexBasis: 150, flexGrow: 1, minWidth: 120 },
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
      backgroundColor: colors.panelRaised,
      padding: 8,
      borderRadius: 7,
      justifyContent: 'center',
    },
    heading: { fontSize: 17, fontWeight: '600' },
  });
};
