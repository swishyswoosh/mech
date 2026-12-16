import { View } from 'react-native';
import type { Command } from '../../core/index.ts';
import { HudButton } from '../components/Hud.tsx';
import { HudPage } from '../components/HudPage.tsx';
import { SoundVolume } from '../components/SoundVolume.tsx';
import { LibraryCatalog } from '../library/LibraryCatalog.tsx';
import { LibraryDetails } from '../library/LibraryDetails.tsx';
import type { HudPreferences } from '../library/preferences.ts';
import { useLibraryBrowser } from '../library/useLibraryBrowser.ts';
import type { ControllerSession } from '../session/ControllerSession.ts';
import { HudText } from '../theme/Theme.tsx';
export function Library({
  session,
  ready,
  execute,
  notify,
  initialKind = 'sounds',
  pinSlot,
  onHudChanged,
  onHome,
}: {
  session: ControllerSession;
  ready: boolean;
  execute: (command: Command) => Promise<unknown>;
  notify: (text: string) => void;
  initialKind?: 'sounds' | 'animations';
  pinSlot?: number;
  onHudChanged?: (prefs: HudPreferences) => void;
  onHome?: () => void;
}) {
  const model = useLibraryBrowser({
    session,
    ready,
    execute,
    notify,
    initialKind,
    pinSlot,
    onHudChanged,
  });
  const { nativeLandscape, s, colors, width } = model.presentation;
  const { favoriteRead, lightLibrary, kind, visible } = model.catalog;

  return (
    <HudPage
      contentContainerStyle={{
        padding: nativeLandscape ? 8 : 16,
        paddingBottom: nativeLandscape ? 8 : 16,
        gap: nativeLandscape ? 4 : 10,
      }}
    >
      {!!favoriteRead.error && (
        <HudText accessibilityRole="alert" style={{ fontSize: 12 }}>
          {favoriteRead.error}
        </HudText>
      )}
      {!!lightLibrary.error && kind === 'animations' && (
        <HudText accessibilityRole="alert">{lightLibrary.error}</HudText>
      )}
      {!nativeLandscape && (
        <View style={s.row}>
          <HudText kind="heading" style={{ fontSize: 22, color: colors.primary, flex: 1 }}>
            {kind === 'sounds' ? 'Sounds' : 'Animations'}
          </HudText>
          <HudText muted style={{ fontSize: 12 }}>
            {visible.length} items{ready ? '' : ' · browse offline'}
          </HudText>
          {onHome && (
            <HudButton
              label="Home"
              onPress={onHome}
              style={[s.smallButton, nativeLandscape && { minHeight: 24, paddingVertical: 2 }]}
            />
          )}
        </View>
      )}
      <View
        style={{
          flexDirection: width >= 900 || nativeLandscape ? 'row' : 'column',
          gap: nativeLandscape ? 10 : 16,
          alignItems: 'stretch',
        }}
      >
        <LibraryCatalog model={model} />
        <LibraryDetails model={model} session={session} ready={ready} />
      </View>
      {kind === 'sounds' && (
        <SoundVolume session={session} ready={ready} execute={execute} notify={notify} />
      )}
    </HudPage>
  );
}
