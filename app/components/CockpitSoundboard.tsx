import React from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { libraryItem } from '../library/catalog.ts';
import { HudText } from '../theme/Theme.tsx';
import { useColors } from '../theme/useColors.ts';
import type { CockpitSurfaceProps } from './cockpitSurfaceTypes.ts';
import type { CockpitLayout } from './useCockpitLayout.ts';
function SoundGlyph({ name, size = 20 }: { name: string; size?: number }) {
  const colors = useColors();

  const n = name.toLowerCase();
  const mood = /positive|happy|laugh|sad|negative/.test(n);
  let path = 'M9 18V5l10-2v13M9 8l10-2';
  if (/alarm/.test(n)) path = 'M5 17h14M7 17v-6a5 5 0 0 1 10 0v6M9 21h6M12 2v2M3 7l2 1M21 7l-2 1';
  else if (/scream/.test(n)) path = 'M13 2L5 14h6l-1 8 9-13h-7z';
  else if (/yes/.test(n)) path = 'M5 12l5 5L20 6';
  else if (/\bno\b/.test(n)) path = 'M6 6l12 12M18 6L6 18';
  else if (mood)
    path = /sad|negative/.test(n)
      ? 'M8 16q4-5 8 0M8 9h.01M16 9h.01'
      : 'M7 14q5 6 10 0M8 9h.01M16 9h.01';
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors.primary}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      {mood && <Circle cx={12} cy={12} r={9} />}
      <Path d={path} />
      {!mood && path.startsWith('M9 18') && (
        <>
          <Circle cx={6} cy={18} r={3} />
          <Circle cx={16} cy={16} r={3} />
        </>
      )}
    </Svg>
  );
}
const shortName = (name: string) =>
  name
    .replace(/^Positive 1$/, 'Happy')
    .replace(/^Sad 1$/, 'Sad')
    .replace(/^Alarm 1$/, 'Alarm')
    .replace(/^Laugh 1$/, 'Laugh')
    .replace(/^Hey 1$/, 'Hey')
    .replace(/^Emote /, '');
export function CockpitSoundboard({
  p,
  layout,
  customizing,
  setCustomizing,
}: {
  p: Pick<CockpitSurfaceProps, 'prefs' | 'soundReady' | 'ready' | 'onLibrary' | 'onSlot'>;
  layout: Pick<CockpitLayout, 'low' | 'compact' | 'soundHeight'>;
  customizing: boolean;
  setCustomizing: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { low, compact, soundHeight } = layout;
  const colors = useColors();
  return (
    <View
      style={{
        width: soundHeight * 3 + (low ? 8 : 16),
        flexShrink: 0,
        minWidth: 0,
        maxWidth: compact ? 280 : 380,
        gap: 4,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: low ? 'flex-end' : 'space-between',
        }}
      >
        {!low && (
          <HudText kind="mono" muted style={{ fontSize: 9 }}>
            {customizing ? 'CHOOSE A BUTTON TO REPLACE' : 'SOUNDBOARD'}
          </HudText>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={customizing ? 'Done customizing sounds' : 'Customize cockpit sounds'}
          accessibilityState={{ selected: customizing }}
          onPress={() => setCustomizing(!customizing)}
          style={{
            minHeight: low ? 18 : 32,
            paddingHorizontal: low ? 0 : 6,
            justifyContent: 'center',
          }}
        >
          <HudText
            kind="heading"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={{
              fontSize: low ? 8 : 12,
              letterSpacing: low ? 0.5 : 1.8,
              color: colors.primary,
            }}
          >
            {customizing ? 'Done' : 'Customize'}
          </HudText>
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          width: '100%',
          maxWidth: compact ? 280 : 380,
          gap: low ? 4 : 8,
          justifyContent: 'center',
        }}
      >
        {p.prefs.soundboard.map((key, i) => {
          const item = key ? libraryItem(key) : undefined;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={
                customizing
                  ? `Replace soundboard ${i + 1}: ${item?.name || 'Empty'}`
                  : `Soundboard ${i + 1}: ${item?.name || 'Empty'}`
              }
              accessibilityHint={
                customizing ? 'Choose a replacement sound' : 'Long press to change this slot'
              }
              onPress={() => (customizing ? p.onLibrary(i) : p.onSlot(i))}
              onLongPress={() => p.onLibrary(i)}
              disabled={!customizing && !(p.soundReady ?? p.ready) && !!item}
              style={({ pressed }) => ({
                width: soundHeight,
                height: soundHeight,
                minWidth: soundHeight,
                flexGrow: 0,
                minHeight: soundHeight,
                flexDirection: 'column',
                padding: low ? 2 : 5,
                borderWidth: 1,
                borderColor: pressed || customizing ? colors.primary : colors.line,
                borderRadius: 10,
                backgroundColor: pressed ? colors.panelRaised : colors.panel,
                alignItems: 'center',
                justifyContent: 'center',
                gap: low ? 2 : 4,
                opacity: !customizing && !(p.soundReady ?? p.ready) && !!item ? 0.5 : 1,
              })}
            >
              <HudText
                kind="mono"
                muted
                style={{
                  position: 'absolute',
                  top: low ? 1 : 4,
                  right: low ? 2 : 6,
                  fontSize: low ? 7 : 9,
                  lineHeight: low ? 8 : 11,
                }}
              >
                {i + 1}
              </HudText>
              <SoundGlyph
                name={item?.name || 'Choose'}
                size={Platform.OS === 'android' ? Math.min(low ? 18 : 28, soundHeight - 18) : 20}
              />
              <HudText
                kind="heading"
                muted
                numberOfLines={1}
                adjustsFontSizeToFit={low}
                minimumFontScale={0.8}
                style={{
                  fontSize: low ? 8.5 : compact ? 10 : 12,
                  ...(low ? { lineHeight: 10 } : {}),
                  letterSpacing: low ? 0.2 : 0.5,
                  textAlign: 'center',
                  maxWidth: '100%',
                  ...(low ? { width: '100%' } : {}),
                }}
              >
                {item ? shortName(item.name) : 'Choose'}
              </HudText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
