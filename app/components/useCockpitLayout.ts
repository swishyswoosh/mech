import { useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
export function useCockpitLayout() {
  const { height, width } = useWindowDimensions();
  const [surface, setSurface] = useState({ width, height: 400 });
  const low = height < 500 || (Platform.OS === 'android' && height < 600);
  const compact = surface.height < 560;
  const tight = compact && surface.width < 750;
  const [driveWidth, setDriveWidth] = useState(190);
  const sensorHeight = low ? 48 : 64;
  const [controlsHeight, setControlsHeight] = useState(260);
  const [rightWidth, setRightWidth] = useState(400);
  const stickSize = Math.max(
    low ? 100 : 140,
    Math.min(low ? 180 : 300, driveWidth - 8, controlsHeight - (low ? 30 : 54)),
  );
  const dialSize = Math.max(
    low ? 64 : 96,
    Math.min(low ? 150 : 240, controlsHeight - 64, rightWidth * 0.46),
  );
  const soundHeight = Math.max(
    low ? 24 : 36,
    Math.min(
      low ? 48 : 72,
      (controlsHeight - (low ? 30 : 40)) / 3,
      (rightWidth - dialSize - 24) / 3,
    ),
  );
  const stanceHeight = low ? Math.min(36, Math.max(28, controlsHeight * 0.18)) : 40;
  const stopHeight = low ? Math.min(44, Math.max(32, controlsHeight * 0.22)) : 52;
  const gearStep = Math.max(
    low ? 18 : 28,
    Math.min(low ? 40 : 54, (controlsHeight - stanceHeight - stopHeight - (low ? 12 : 32)) / 4),
  );
  const shifterWidth = low ? 64 : 84;
  return {
    low,
    compact,
    tight,
    sensorHeight,
    stickSize,
    dialSize,
    soundHeight,
    stanceHeight,
    stopHeight,
    gearStep,
    shifterWidth,
    setSurface,
    setControlsHeight,
    setDriveWidth,
    setRightWidth,
  };
}
export type CockpitLayout = ReturnType<typeof useCockpitLayout>;
