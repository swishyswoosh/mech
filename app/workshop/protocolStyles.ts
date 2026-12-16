import { inputTheme } from '../theme/appearance.ts';
import { Platform, StyleSheet } from 'react-native';
import type { Palette } from '../theme/appearance.ts';
export const makeStyles = (colors: Palette) => {
  const { inputSurface } = inputTheme(colors);
  return StyleSheet.create({
    card: {
      backgroundColor: colors.panel,
      borderWidth: 1,
      borderColor: colors.line2,
      borderRadius: 10,
      padding: 10,
      marginVertical: 2,
      gap: 8,
    },
    title: { fontSize: 17, fontWeight: '600', color: colors.text },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    button: {
      minHeight: Platform.OS === 'web' ? 32 : 44,
      padding: 8,
      justifyContent: 'center',
      backgroundColor: colors.panelRaised,
      borderRadius: 7,
      marginVertical: 2,
    },
    input: {
      ...inputSurface,
      minHeight: Platform.OS === 'web' ? 32 : 44,
      borderWidth: 1,
      borderColor: colors.line2,
      borderRadius: 5,
      padding: 8,
      fontSize: 14,
    },
    canvas: {
      height: 260,
      width: '100%',
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.line2,
      overflow: 'hidden',
    },
  });
};
