import { Pressable, View } from 'react-native';
import { HudButton } from '../components/Hud.tsx';
import { HudText } from '../theme/Theme.tsx';
import { libraryItem } from './catalog.ts';

import type { useLibraryBrowser } from './useLibraryBrowser.ts';

export function LibrarySoundboard({
  model,
  detail,
}: {
  model: ReturnType<typeof useLibraryBrowser>;
  detail: NonNullable<ReturnType<typeof useLibraryBrowser>['catalog']['detail']>;
}) {
  const { nativeLandscape, s, colors } = model.presentation;

  const { hud, slot, setSlot, pinSaving, pin } = model.soundboard;

  return (
    <View style={{ gap: nativeLandscape ? 2 : 6 }}>
      <HudText
        kind="heading"
        style={{
          fontSize: 13,
          ...(nativeLandscape ? { lineHeight: 16 } : {}),
        }}
      >
        COCKPIT BUTTON
      </HudText>
      <View style={[s.categories, nativeLandscape && { gap: 2 }]}>
        {hud.soundboard.map((key, index) => (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`Soundboard slot ${index + 1}: ${key ? libraryItem(key)?.name || 'Empty' : 'Empty'}`}
            accessibilityState={{ selected: slot === index }}
            onPress={() => setSlot(index)}
            style={[
              s.slot,
              nativeLandscape && { minWidth: 24, minHeight: 28 },
              {
                backgroundColor: slot === index ? colors.primary : colors.panel,
              },
            ]}
          >
            <HudText
              kind="mono"
              style={{
                fontSize: 12,
                color: slot === index ? colors.onPrimary : colors.text,
              }}
            >
              {index + 1}
            </HudText>
          </Pressable>
        ))}
      </View>
      <HudText muted style={{ fontSize: 12 }}>
        Current:{' '}
        {hud.soundboard[slot] ? libraryItem(hud.soundboard[slot]!)?.name || 'Empty' : 'Empty'}
      </HudText>
      <HudButton
        label={`Save to cockpit button ${slot + 1}`}
        disabled={pinSaving}
        onPress={() => pin(slot, detail)}
        style={[s.smallButton, nativeLandscape && { minHeight: 24, paddingVertical: 2 }]}
      />
    </View>
  );
}
