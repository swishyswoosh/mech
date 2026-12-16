import { useState } from 'react';
import { Platform, View } from 'react-native';
import { HudText } from '../theme/Theme.tsx';
import { CockpitDrive } from './CockpitDrive.tsx';
import { CockpitSensors } from './CockpitSensors.tsx';
import { CockpitShifter } from './CockpitShifter.tsx';
import { CockpitSoundboard } from './CockpitSoundboard.tsx';
import type { CockpitSurfaceProps } from './cockpitSurfaceTypes.ts';
import { DomeDial } from './DomeDial.tsx';
import { HudPanel, StopButton } from './Hud.tsx';
import { PulseButton } from './PulseButton.tsx';
import { useCockpitLayout } from './useCockpitLayout.ts';
export function CockpitSurface(p: CockpitSurfaceProps) {
  const layout = useCockpitLayout();
  const {
    low,
    compact,
    tight,
    sensorHeight,
    dialSize,
    setSurface,
    setControlsHeight,
    setRightWidth,
  } = layout;
  const [customizing, setCustomizing] = useState(false);
  return (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSurface((old) =>
          old.width === width && old.height === height ? old : { width, height },
        );
      }}
      style={{
        flex: 1,
        minHeight: 0,
        paddingHorizontal: low ? 10 : tight ? 8 : compact ? 18 : 30,
        paddingVertical: low ? 2 : compact ? 8 : 28,
        alignItems: 'center',
      }}
    >
      {p.portrait ? (
        <HudPanel style={{ width: '100%' }}>
          <HudText kind="heading">Rotate to drive</HudText>
          <HudText>Turn your phone sideways for the cockpit. STOP remains available.</HudText>
          <StopButton prominent onPress={p.onStop} stopping={p.stopping} />
        </HudPanel>
      ) : (
        <View
          onLayout={(event) => setControlsHeight(event.nativeEvent.layout.height)}
          style={{
            width: '100%',
            maxWidth: 1200,
            flexGrow: 1,
            flex: 1,
            minHeight: 0,
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: tight ? 8 : compact ? 14 : 30,
            }}
          >
            <CockpitDrive p={p} layout={layout} />
            <CockpitShifter p={p} layout={layout} />
            <View
              onLayout={(event) => setRightWidth(event.nativeEvent.layout.width)}
              style={{
                flex: 1.8,
                minWidth: 0,
                alignSelf: 'stretch',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: low ? 8 : compact ? 8 : 20,
                flexDirection: 'row',
              }}
            >
              <View style={{ width: dialSize, alignSelf: 'center' }}>
                <DomeDial {...p.dome} size={dialSize} showFineControls />
              </View>
              <CockpitSoundboard
                p={p}
                layout={layout}
                customizing={customizing}
                setCustomizing={setCustomizing}
              />
            </View>
          </View>
          {p.prefs.showNudges && (
            <View style={{ marginTop: 14, gap: 6 }}>
              <HudText kind="mono" muted>
                ACCESSIBLE NUDGES · 200 MS
              </HudText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(['Forward', 'Reverse', 'Turn Left', 'Turn Right'] as const).map((d) => (
                  <PulseButton
                    key={d}
                    label={`Nudge ${d}`}
                    disabled={!p.ready || p.wizard || p.pulseBusy}
                    onPress={() => p.onNudge(d)}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      )}
      {Platform.OS === 'web' && (
        <HudText
          kind="mono"
          muted
          style={{
            width: '100%',
            maxWidth: 1100,
            fontSize: 9,
            lineHeight: 14,
            marginTop: low ? 2 : 6,
            textAlign: 'center',
          }}
        >
          WASD / arrows drive · Q/E dome · C center · 1–9 soundboard · [ ] gear · T stance · H home
        </HudText>
      )}
      <View
        style={{
          width: '100%',
          height: p.portrait ? undefined : sensorHeight,
          flexShrink: 0,
          justifyContent: 'flex-end',
        }}
      >
        <CockpitSensors portrait={p.portrait} />
      </View>
      {p.children}
    </View>
  );
}
