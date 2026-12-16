import { StyleSheet } from 'react-native';
import type { Palette } from '../theme/appearance.ts';
export const makeLightStyles = (colors: Palette) => {
  return StyleSheet.create({
    card: { flex: 1, minHeight: 0, padding: 12, gap: 8 },
    tabs: {
      flexShrink: 0,
      zIndex: 1,
      backgroundColor: colors.panel,
      flexDirection: 'row',
      flexWrap: 'wrap',
      borderBottomWidth: 1,
      borderBottomColor: colors.line,
      gap: 6,
    },
    tab: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
    },
    workbench: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 12 },
    presetRail: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingRight: 8,
      borderRightWidth: 1,
      borderRightColor: colors.line,
    },
    body: { flex: 1, minHeight: 0, minWidth: 0, justifyContent: 'center' },
    chooser: { alignItems: 'center', justifyContent: 'center', width: '100%' },
    fixed: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      paddingHorizontal: 12,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
    },
    smallButton: { minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 },
  });
};
