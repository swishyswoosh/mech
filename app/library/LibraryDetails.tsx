import { Platform, View } from 'react-native';
import { HudButton, HudPanel } from '../components/Hud.tsx';
import type { ControllerSession } from '../session/ControllerSession.ts';
import { HudText } from '../theme/Theme.tsx';
import { libraryItems } from './catalog.ts';
import { DomeAnimationControls } from './DomeAnimationControls.tsx';
import { LibraryPlaybackControls } from './LibraryPlaybackControls.tsx';
import { LibrarySoundboard } from './LibrarySoundboard.tsx';
import { libraryStops, playbackLabel } from './playback.ts';

import type { useLibraryBrowser } from './useLibraryBrowser.ts';

export function LibraryDetails({
  model,
  session,
  ready,
}: {
  model: ReturnType<typeof useLibraryBrowser>;
  session: ControllerSession;
  ready: boolean;
}) {
  const { nativeLandscape, s, colors } = model.presentation;
  const { kind, detail } = model.catalog;
  const { rainbowRunning, lightRunning, play, setDomeRunning, demo, playback, state, clock } =
    model.actions;

  return (
    <HudPanel
      style={[s.details, nativeLandscape && { padding: 6, gap: 2 }]}
      accessibilityLabel="Selected library item"
    >
      {detail ? (
        <>
          <HudText
            kind="heading"
            numberOfLines={2}
            style={{
              fontSize: nativeLandscape ? 16 : 22,
              ...(nativeLandscape ? { lineHeight: 18 } : {}),
              color: colors.primary,
            }}
          >
            {detail.name}
          </HudText>
          <View style={s.row}>
            <LibraryPlaybackControls model={model} ready={ready} detail={detail} />
          </View>
          {detail.dome ? (
            <DomeAnimationControls
              key={detail.key}
              session={session}
              kind={detail.dome}
              ready={ready}
              onRunning={setDomeRunning}
            />
          ) : detail.lightPreset ? (
            <HudText muted style={{ fontSize: 12 }}>
              {lightRunning
                ? `${detail.name} playing`
                : `${detail.lightPreset.effect.mode[0].toUpperCase() + detail.lightPreset.effect.mode.slice(1)} light preset`}
            </HudText>
          ) : detail.lightEffect ? (
            <HudText muted style={{ fontSize: 12 }}>
              {rainbowRunning
                ? 'Rainbow running · Stop animation to end'
                : 'Dome lights · repeats until stopped'}
            </HudText>
          ) : (
            <LibrarySoundboard model={model} detail={detail} />
          )}
        </>
      ) : (
        <HudText muted>Select a matching item to play or customize a cockpit button.</HudText>
      )}
      <View style={[s.row, nativeLandscape && { flexWrap: 'nowrap', gap: 4 }]}>
        {kind === 'animations' && (
          <HudButton
            label={libraryStops.animation.label}
            disabled={!ready}
            style={[
              s.smallButton,
              nativeLandscape && {
                minHeight: 24,
                paddingVertical: 2,
                paddingHorizontal: 4,
                flex: 1,
                minWidth: 0,
              },
            ]}
            onPress={() => void play(undefined, 'animation')}
          />
        )}
        <HudButton
          label={libraryStops.audio.label}
          disabled={!ready}
          style={[
            s.smallButton,
            nativeLandscape && {
              minHeight: 24,
              paddingVertical: 2,
              paddingHorizontal: 4,
              flex: 1,
              minWidth: 0,
            },
          ]}
          onPress={() => void play(undefined, 'audio')}
        />
      </View>
      {demo?.playback && (
        <HudText kind="mono" style={{ fontSize: 12 }}>
          OFFLINE ·{' '}
          {libraryItems.find(
            (item) =>
              item.kind === demo.playback!.kind &&
              (item.kind === 'sound' ? item.sector : item.id) === demo.playback!.id,
          )?.name ?? 'Playback'}{' '}
          playing
        </HudText>
      )}
      {!demo && state && !(Platform.OS === 'android' && kind === 'sounds') && (
        <View accessibilityLiveRegion="polite" style={{ gap: 3 }}>
          <HudText style={{ fontSize: 12 }}>
            {state.name} · {playbackLabel(state)}
          </HudText>
          {state.status === 'acknowledged' && (
            <HudText kind="mono" muted style={{ fontSize: 11 }}>
              Elapsed {(playback.elapsed(clock) / 1000).toFixed(1)} s
            </HudText>
          )}
        </View>
      )}
    </HudPanel>
  );
}
