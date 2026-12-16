import { makeStyles } from './libraryStyles.ts';
import { useAppActive } from '../platform/useAppActive.ts';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { inputTheme } from '../theme/appearance.ts';
import { LightEffectPlayer } from '../library/LightEffectPlayer.ts';
import { readLightPresets } from '../library/lightPresets.ts';
import { selectedLightCommand } from '../library/lights.ts';
import { useState, useEffect, useRef } from 'react';
import { useWindowDimensions, Platform } from 'react-native';
import type { ControllerSession } from '../session/ControllerSession.ts';
import { usePreferenceRevision } from '../session/hooks.ts';
import { readOptionalPreference } from '../library/optionalPreference.ts';
import { commands, requiresMotionArm } from '../../core/index.ts';
import type { Command } from '../../core/index.ts';
import { libraryPage } from '../library/libraryPage.ts';
import { RainbowAnimation } from '../library/rainbow.ts';
import { LibraryPlayback, libraryStops } from '../library/playback.ts';
import { useSessionSnapshot } from '../session/hooks.ts';
import { searchLibrary, loadFavorites, toggleFavorite } from '../library/catalog.ts';
import type { LibraryItem } from '../library/catalog.ts';
import { loadHudPreferences, saveHudPreferences, pinSoundboard } from '../library/preferences.ts';
import type { HudPreferences } from '../library/preferences.ts';

export function useLibraryBrowser({
  session,
  ready,
  execute,
  notify,
  initialKind = 'sounds',
  pinSlot,
  onHudChanged,
}: {
  session: ControllerSession;
  ready: boolean;
  execute: (command: Command) => Promise<unknown>;
  notify: (text: string) => void;
  initialKind?: 'sounds' | 'animations';
  pinSlot?: number;
  onHudChanged?: (prefs: HudPreferences) => void;
}) {
  const active = useAppActive();
  const demo = useSessionSnapshot(session).demo;
  const colors = useColors();
  const s = useThemedStyles(makeStyles);
  const { inputPalette } = inputTheme(colors);

  const kind = initialKind;
  const { width, height } = useWindowDimensions();
  const nativeLandscape = Platform.OS === 'android' && width > height;
  const [page, setPage] = useState(0);
  const [selectedKey, setSelectedKey] = useState('');
  const [slot, setSlot] = useState(pinSlot ?? 0);
  const [favoriteSaving, setFavoriteSaving] = useState(false);
  const favoritePending = useRef(false);
  const [pinSaving, setPinSaving] = useState(false);
  const pinPending = useRef(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [favoriteRead, setFavoriteRead] = useState(() =>
    readOptionalPreference(session, 'libraryFavorites', 'library favorites'),
  );
  const [lightLibrary, setLightLibrary] = useState(() =>
    readLightPresets((key) => session.loadPreference(key)),
  );
  const savedLightKeys = lightLibrary.presets.map(
    (preset) => `lights:saved:${encodeURIComponent(preset.id)}`,
  );
  const [favorites, setFavorites] = useState(() =>
    loadFavorites(favoriteRead.value, savedLightKeys),
  );
  const [busy, setBusy] = useState(false);
  const [hud, setHud] = useState(() => loadHudPreferences(session));
  const [playback] = useState(() => new LibraryPlayback());
  const [, refresh] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [rainbowRunning, setRainbowRunning] = useState(false);
  const [rainbow] = useState(() => new RainbowAnimation(session, setRainbowRunning));
  const [lightRunning, setLightRunning] = useState(false);
  const [domeRunning, setDomeRunning] = useState(false);
  const [lightPlayer] = useState(() => new LightEffectPlayer(session, () => {}, setLightRunning));
  useEffect(() => {
    const remove = session.registerCancel(() => {
      void lightPlayer.cancel(false).catch(() => {});
    });
    return () => {
      remove();
      void lightPlayer.cancel(false).catch(() => {});
    };
  }, [session, lightPlayer]);
  useEffect(() => () => rainbow.cancel(), [rainbow]);
  useEffect(() => {
    if (!ready) {
      rainbow.cancel();
      void lightPlayer.cancel(false).catch(() => {});
    }
  }, [ready, rainbow, lightPlayer]);
  const preferenceRevision = usePreferenceRevision(session);
  useEffect(() => {
    const read = readOptionalPreference(session, 'libraryFavorites', 'library favorites');
    setFavoriteRead(read);
    const lights = readLightPresets((key) => session.loadPreference(key));
    setLightLibrary(lights);
    setFavorites(
      loadFavorites(
        read.value,
        lights.presets.map((preset) => `lights:saved:${encodeURIComponent(preset.id)}`),
      ),
    );
    setHud(loadHudPreferences(session));
  }, [session, preferenceRevision]);
  useEffect(
    () =>
      session.subscribeEvents((event) => {
        if (playback.accept(event)) refresh((n) => n + 1);
      }),
    [session, playback],
  );
  useEffect(
    () =>
      session.registerCancel(() => {
        playback.interrupt();
        refresh((n) => n + 1);
      }),
    [session, playback],
  );
  useEffect(() => {
    if (!ready) {
      playback.interrupt();
      refresh((n) => n + 1);
    }
  }, [ready, playback]);
  useEffect(() => {
    if (!active || demo) return;
    const timer = setInterval(() => setClock(Date.now()), 500);
    return () => clearInterval(timer);
  }, [active, !!demo]);
  const state = playback.state;
  const visible = searchLibrary({
    kind,
    category,
    query,
    favorites,
    favoritesOnly: favoriteOnly,
    lightPresets: lightLibrary.presets,
    pinnedSounds: hud.soundboard,
  });
  const catalogPage = libraryPage(visible, page, selectedKey, nativeLandscape ? 9 : 6);
  const detail = catalogPage.selected;
  const resetPage = () => {
    setPage(0);
    setSelectedKey('');
  };
  const categories = [
    'All',
    ...new Set(
      searchLibrary({
        kind,
        category: 'All',
        query: '',
        favorites: [],
        favoritesOnly: false,
        lightPresets: lightLibrary.presets,
        pinnedSounds: hud.soundboard,
      }).map((item) => item.category),
    ),
  ];
  const play = async (item?: LibraryItem, stop?: 'animation' | 'audio') => {
    if (!ready || (busy && !stop)) return;
    if (stop === 'animation' && domeRunning) {
      try {
        await session.stop(true);
      } catch (error) {
        notify(String(error));
      }
      return;
    }
    if (stop && session.parked && busy) {
      try {
        if (stop === 'animation') await session.stop(true);
        else await session.execute(commands.stopAudio());
      } catch (error) {
        notify(String(error));
      }
      return;
    }
    if (item?.lightEffect === 'rainbow') {
      if (rainbowRunning) return;
      void lightPlayer.cancel(false).catch((error) => notify(String(error)));
      playback.interrupt();
      void rainbow.start().catch((error) => notify(String(error)));
      return;
    }
    if (stop !== 'audio') {
      rainbow.cancel();
      void lightPlayer.cancel(!item).catch((error) => notify(String(error)));
    }
    setBusy(true);
    try {
      if (item?.lightPreset) {
        playback.interrupt();
        const preset = item.lightPreset;
        if (preset.effect.mode === 'steady') {
          session.cancelLocalSources();
          await execute(selectedLightCommand(preset.values, preset.selected));
        } else {
          void lightPlayer
            .start(preset.values, preset.selected, preset.effect)
            .catch((error) => notify(String(error)));
        }
        return;
      }
      const command = item
        ? item.kind === 'sound'
          ? commands.audio(item.sector!)
          : commands.animation(item.id)
        : libraryStops[stop === 'animation' ? 'animation' : 'audio'].build();
      session.assertManualSource(command);
      if (requiresMotionArm(command)) session.armMotion();
      await execute(command);
    } catch (error) {
      notify(String(error));
    } finally {
      setBusy(false);
    }
  };
  const favorite = async (key: string) => {
    if (favoritePending.current) return;
    favoritePending.current = true;
    setFavoriteSaving(true);
    try {
      const read = readOptionalPreference(session, 'libraryFavorites', 'library favorites');
      if (read.error) throw new Error(read.error);
      const current = loadFavorites(read.value, savedLightKeys);
      const next = toggleFavorite(current, key);
      await session.savePreference('libraryFavorites', JSON.stringify(next));
      const saved = readOptionalPreference(session, 'libraryFavorites', 'library favorites');
      setFavoriteRead(saved);
      setFavorites(loadFavorites(saved.value, savedLightKeys));
    } catch (error) {
      notify(String(error));
    } finally {
      favoritePending.current = false;
      setFavoriteSaving(false);
    }
  };
  const pin = async (slot: number, item: LibraryItem) => {
    if (pinPending.current) return;
    pinPending.current = true;
    setPinSaving(true);
    try {
      const next = pinSoundboard(loadHudPreferences(session), slot, item.key);
      await saveHudPreferences(session, next);
      const saved = loadHudPreferences(session);
      setHud(saved);
      onHudChanged?.(saved);
      notify(`${item.name} pinned to slot ${slot + 1}.`);
    } catch (error) {
      notify(String(error));
    } finally {
      pinPending.current = false;
      setPinSaving(false);
    }
  };

  return {
    presentation: { nativeLandscape, s, colors, width, inputPalette },
    catalog: {
      favoriteRead,
      lightLibrary,
      kind,
      visible,
      query,
      setQuery,
      resetPage,
      favoriteOnly,
      setFavoriteOnly,
      categories,
      setCategory,
      catalogPage,
      detail,
      setSelectedKey,
      favorites,
      category,
      setPage,
    },
    actions: {
      busy,
      rainbowRunning,
      lightRunning,
      play,
      favoriteSaving,
      favorite,
      setDomeRunning,
      demo,
      playback,
      state,
      clock,
    },
    soundboard: { hud, slot, setSlot, pinSaving, pin },
  };
}
