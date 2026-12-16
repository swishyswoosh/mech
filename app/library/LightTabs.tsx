import React from 'react';
import { Platform, Pressable, View } from 'react-native';
import { HudText } from '../theme/Theme.tsx';
import { useColors, useThemedStyles } from '../theme/useColors.ts';

import { makeLightStyles } from './lightStyles.ts';
import type { useLightsEditor } from './useLightsEditor.ts';

export function LightTabs({ model }: { model: ReturnType<typeof useLightsEditor> }) {
  const { low, narrow } = model.layout;
  const { tabs, tab, switching, replaceSelection, setTab, tabKey } = model.navigation;
  const colors = useColors();
  const s = useThemedStyles(makeLightStyles);

  return (
    <View accessibilityRole={'tablist' as never} accessibilityLabel="Choose a light" style={s.tabs}>
      {[
        { label: 'Front', ids: ['front', 'front-readout', 'projector'] },
        { label: 'Rear', ids: ['rear', 'rear-readout'] },
        { label: '', ids: ['presets'] },
      ].map((group) => (
        <View
          key={group.ids[0]}
          nativeID={`light-group-${group.label.toLowerCase() || 'all'}`}
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 8,
            padding: 2,
            backgroundColor: colors.panel,
            flexGrow: group.ids.length,
            flexBasis: narrow
              ? group.label === 'Front'
                ? '100%'
                : group.label === 'Rear'
                  ? '64%'
                  : '30%'
              : 0,
            minWidth: 0,
          }}
        >
          <HudText
            style={{
              fontSize: 11,
              fontWeight: '600',
              letterSpacing: 1,
              color: colors.text,
              textAlign: 'center',
              minHeight: 16,
            }}
          >
            {group.label || 'All lights'}
          </HudText>
          <View style={{ flexDirection: 'row' }}>
            {group.ids
              .map((id) => tabs.find((item) => item.id === id)!)
              .map((item) => (
                <Pressable
                  key={item.id}
                  nativeID={`light-tab-${item.id}`}
                  accessibilityRole="tab"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: tab === item.id }}
                  aria-selected={tab === item.id}
                  disabled={switching}
                  onPress={() => {
                    void replaceSelection(() => setTab(item.id));
                  }}
                  {...(Platform.OS === 'web'
                    ? {
                        onKeyDown: tabKey as unknown as NonNullable<
                          React.ComponentProps<typeof Pressable>['onKeyDown']
                        >,
                        tabIndex: tab === item.id ? 0 : -1,
                        'aria-controls': 'selected-light-controls',
                      }
                    : {})}
                  style={[
                    s.tab,
                    low && { paddingVertical: 4, minHeight: 32 },
                    tab === item.id && {
                      borderBottomColor: colors.primary,
                      backgroundColor: colors.panel,
                    },
                  ]}
                >
                  <HudText
                    style={{
                      fontSize: low || narrow ? 12 : 14,
                      color: tab === item.id ? colors.primaryHi : colors.textMuted,
                    }}
                  >
                    {item.label
                      .replace(/^(Front|Rear) /, '')
                      .replace(/^./, (letter) => letter.toUpperCase())}
                  </HudText>
                </Pressable>
              ))}
          </View>
        </View>
      ))}
    </View>
  );
}
