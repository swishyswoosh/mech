import { StyleSheet } from 'react-native';
import type { Palette } from '../theme/appearance.ts';
import { inputTheme } from '../theme/appearance.ts';
export const makeStyles = (colors: Palette) => {
  const { inputSurface } = inputTheme(colors);
  return StyleSheet.create({
    search: {
      ...inputSurface,
      flex: 1,
      minWidth: 0,
      minHeight: 40,
      height: 40,
      padding: 8,
      fontSize: 14,
      borderWidth: 1,
      borderColor: colors.line2,
      borderRadius: 4,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
    },
    categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
    chip: {
      minHeight: 30,
      paddingHorizontal: 9,
      borderRadius: 6,
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.line,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    choice: {
      width: '47%',
      flexGrow: 1,
      minHeight: 56,
      padding: 8,
      gap: 3,
      borderWidth: 1,
      borderRadius: 8,
    },
    details: { flex: 1, minWidth: 0, padding: 14, gap: 10 },
    play: {
      flex: 1,
      minHeight: 44,
      padding: 8,
      backgroundColor: colors.primary,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    favorite: {
      minHeight: 44,
      padding: 8,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallButton: { minHeight: 34, paddingVertical: 5, paddingHorizontal: 10 },
    slot: {
      minWidth: 32,
      minHeight: 32,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.line,
    },
  });
};
