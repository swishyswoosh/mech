import { Pressable } from 'react-native';
import { HudText } from '../theme/Theme.tsx';

import type { useLibraryBrowser } from './useLibraryBrowser.ts';

export function LibraryPlaybackControls({
  model,
  ready,
  detail,
}: {
  model: ReturnType<typeof useLibraryBrowser>;
  ready: boolean;
  detail: NonNullable<ReturnType<typeof useLibraryBrowser>['catalog']['detail']>;
}) {
  const { nativeLandscape, s, colors } = model.presentation;
  const { favorites } = model.catalog;
  const { busy, rainbowRunning, lightRunning, play, favoriteSaving, favorite } = model.actions;

  const playDisabled =
    !ready ||
    busy ||
    (!!detail.lightEffect && rainbowRunning) ||
    (!!detail.lightPreset && lightRunning);
  return (
    <>
      {!detail.dome && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${detail.name}`}
          accessibilityState={{
            disabled: playDisabled,
          }}
          disabled={playDisabled}
          onPress={() => void play(detail)}
          style={({ pressed }) => [
            s.play,
            nativeLandscape && {
              minHeight: 32,
              paddingVertical: 2,
              paddingHorizontal: 8,
            },
            { opacity: !ready || busy ? 0.45 : pressed ? 0.7 : 1 },
          ]}
        >
          <HudText
            kind="heading"
            style={{
              fontSize: nativeLandscape ? 12 : 16,
              color: colors.onPrimary,
            }}
          >
            Play
          </HudText>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${favorites.includes(detail.key) ? 'Unfavorite' : 'Favorite'} ${detail.name}`}
        accessibilityState={{
          selected: favorites.includes(detail.key),
          disabled: favoriteSaving,
        }}
        disabled={favoriteSaving}
        onPress={() => favorite(detail.key)}
        style={({ pressed }) => [
          s.favorite,
          nativeLandscape && {
            minHeight: 32,
            paddingVertical: 2,
            paddingHorizontal: 8,
          },
          { opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <HudText
          kind="heading"
          style={{
            fontSize: nativeLandscape ? 12 : 16,
            color: colors.primary,
          }}
        >
          {favorites.includes(detail.key) ? '★ Favorited' : '☆ Favorite'}
        </HudText>
      </Pressable>
    </>
  );
}
