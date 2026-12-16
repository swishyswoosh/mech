import React from 'react';
import { Platform } from 'react-native';
import { selectedLightCommand } from '../../core/controlValues.ts';
import { useThemedStyles } from '../theme/useColors.ts';
import { FineControlAction, FineControlField } from './FineControlFields.tsx';
import { makeFineControlStyles } from './fineControlStyles.ts';
import type { FineLightPreset } from './fineControlTypes.ts';
import { Text, View } from './primitives.tsx';
import type { FineControlsModel } from './useFineControls.ts';
const channelNames = [
  'Front PSI red',
  'Front PSI green',
  'Front PSI blue',
  'Rear PSI red',
  'Rear PSI green',
  'Rear PSI blue',
  'Logic display',
  'Holoprojector',
];
export function FineLightControls({ model }: { model: FineControlsModel }) {
  const { port } = model.environment;
  const { ready, act, send } = model.actions;
  const {
    values,
    setValues,
    selected,
    setSelected,
    preset,
    setPreset,
    presetName,
    setPresetName,
    savedPresetName,
  } = model.lights;
  const s = useThemedStyles(makeFineControlStyles);
  return (
    <>
      <View style={s.row}>
        {Platform.OS === 'web' &&
          [0, 3].map((offset) => (
            <View key={offset} style={s.row}>
              <Text>{offset === 0 ? 'Front' : 'Rear'} PSI color draft</Text>
              {React.createElement('input', {
                type: 'color',
                'aria-label': `${offset === 0 ? 'Front' : 'Rear'} PSI color`,
                value:
                  '#' +
                  values
                    .slice(offset, offset + 3)
                    .map((v) =>
                      Math.round(Math.max(0, Math.min(255, Number(v) || 0)))
                        .toString(16)
                        .padStart(2, '0'),
                    )
                    .join(''),
                onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                  const rgb = event.target.value.slice(1).match(/../g)!;
                  setValues(
                    values.map((old, i) =>
                      i >= offset && i < offset + 3 ? String(parseInt(rgb[i - offset], 16)) : old,
                    ),
                  );
                },
                style: { minWidth: 60, minHeight: 32 },
              })}
            </View>
          ))}
      </View>
      {[
        [0, 1, 2],
        [3, 4, 5],
        [6, 7],
      ].map((indices, group) => (
        <View key={group} style={{ gap: 6 }}>
          {group < 2 && <Text>{group === 0 ? 'Front dome' : 'Rear dome'}</Text>}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            {indices.map((i, channel) => (
              <View key={i} style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <FineControlField
                  label={`${channelNames[i]} byte`}
                  shortLabel={group < 2 ? ['R', 'G', 'B'][channel] : channelNames[i]}
                  value={values[i]}
                  set={(v) => setValues(values.map((old, j) => (i === j ? v : old)))}
                />
                <FineControlAction
                  text={selected[i] ? 'Included' : 'Excluded'}
                  title={`${selected[i] ? 'Selected' : 'Excluded'}: ${channelNames[i]} (mask ${2 ** i})`}
                  run={() => setSelected(selected.map((v, j) => (i === j ? !v : v)))}
                />
              </View>
            ))}
          </View>
        </View>
      ))}
      <FineControlAction
        title="Apply selected LED channels"
        disabled={!ready}
        run={() => send(() => selectedLightCommand(values, selected))}
      />
      <View style={s.row}>
        <FineControlField label="Light preset name" value={presetName} set={setPresetName} />
        <FineControlAction
          title="Save light preset locally"
          run={() =>
            void act(async () => {
              const data = JSON.stringify({ values, selected });
              selectedLightCommand(values, selected);
              await port.savePreference('lightPreset', data);
              await port.savePreference('lightPresetName', presetName);
              setPreset(data);
            })
          }
        />
        <FineControlAction
          title={`Load saved light preset: ${savedPresetName.value || 'none'}`}
          disabled={!preset}
          run={() =>
            void act(async () => {
              const data = JSON.parse(preset) as FineLightPreset;
              selectedLightCommand(data.values, data.selected);
              setValues(data.values);
              setSelected(data.selected);
            })
          }
        />
      </View>
      <Text>
        Loading edits the draft only. Apply explicitly sends selected channels. Start idle LED
        animation restores the firmware light routine.
      </Text>
    </>
  );
}
