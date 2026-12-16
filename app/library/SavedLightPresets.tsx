import { Pressable, ScrollView, View } from 'react-native';
import { HudButton } from '../components/Hud.tsx';
import { HudText } from '../theme/Theme.tsx';
import { useColors, useThemedStyles } from '../theme/useColors.ts';
import { LibraryField } from './Fields.tsx';

import { makeLightStyles } from './lightStyles.ts';
import type { useLightsEditor } from './useLightsEditor.ts';

export function SavedLightPresets({ model }: { model: ReturnType<typeof useLightsEditor> }) {
  const { width } = model.layout;
  const { switching, replaceSelection } = model.navigation;
  const { selected, change, setSelected, channelNames, draftValues } = model.channels;
  const {
    fresh,
    saved,
    page,
    name,
    editingId,
    load,
    pageCount,
    setPresetPage,
    editing,
    dirty,
    setName,
    saving,
    savedLibrary,
    save,
    setDeleteTarget,
    presetError,
    deleteTarget,
    remove,
  } = model.presets;
  const { effectValid } = model.effects;
  const colors = useColors();
  const s = useThemedStyles(makeLightStyles);

  return (
    <ScrollView
      style={{ flex: 1, minHeight: 0 }}
      contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={{
          flexDirection: width < 900 ? 'column' : 'row',
          gap: 14,
        }}
      >
        <View style={{ width: width < 900 ? '100%' : 210, gap: 6 }}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <HudText kind="heading" style={{ fontSize: 14 }}>
              Saved presets
            </HudText>
            <HudText muted style={{ fontSize: 11 }}>
              {saved.length}
            </HudText>
          </View>
          {saved.slice(page * 4, page * 4 + 4).map((preset) => (
            <Pressable
              key={preset.id}
              accessibilityRole="button"
              accessibilityLabel={`Select light preset ${preset.name}`}
              accessibilityState={{ selected: editingId === preset.id }}
              onPress={() => load(preset)}
              style={{
                minHeight: 34,
                padding: 8,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: editingId === preset.id ? colors.primary : colors.line,
                backgroundColor: editingId === preset.id ? colors.panelRaised : colors.panel,
              }}
            >
              <HudText
                numberOfLines={1}
                style={{
                  fontSize: 13,
                  color: editingId === preset.id ? colors.primary : colors.text,
                }}
              >
                {preset.name}
              </HudText>
            </Pressable>
          ))}
          {!saved.length && (
            <HudText muted style={{ fontSize: 12 }}>
              No saved presets yet.
            </HudText>
          )}
          {pageCount > 1 && (
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <HudButton
                label="Previous"
                style={{
                  minHeight: 32,
                  paddingVertical: 4,
                  paddingHorizontal: 6,
                }}
                disabled={page === 0}
                onPress={() => setPresetPage(page - 1)}
              />
              <HudText muted style={{ fontSize: 11 }}>
                {page + 1} / {pageCount}
              </HudText>
              <HudButton
                label="Next"
                style={{
                  minHeight: 32,
                  paddingVertical: 4,
                  paddingHorizontal: 6,
                }}
                disabled={page === pageCount - 1}
                onPress={() => setPresetPage(page + 1)}
              />
            </View>
          )}
          <HudButton label="New preset" style={s.smallButton} onPress={fresh} />
        </View>
        <View
          style={{
            flex: width < 900 ? undefined : 1,
            minWidth: 0,
            gap: 8,
          }}
        >
          <HudText muted style={{ fontSize: 12 }}>
            {editing
              ? dirty
                ? 'Unsaved changes'
                : 'Saved preset selected'
              : 'Save these light settings as a new preset'}
          </HudText>
          <LibraryField
            id="hud-light-preset-name"
            label="Light preset name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Evening"
            style={{
              minHeight: 36,
              height: 36,
              padding: 6,
              fontSize: 14,
            }}
          />
          <View style={s.row}>
            <HudButton
              label={editing ? 'Save changes' : 'Save preset'}
              style={[s.smallButton, { flex: 1, paddingHorizontal: 6 }]}
              disabled={saving || !!savedLibrary.error || !effectValid || switching}
              onPress={() => save()}
            />
            {editing && (
              <HudButton
                label="Save as new preset"
                style={[s.smallButton, { paddingHorizontal: 6 }]}
                disabled={saving || !!savedLibrary.error || !effectValid || switching}
                onPress={() => save(true)}
              />
            )}
            {editing && (
              <HudButton
                label="Delete preset"
                style={[s.smallButton, { paddingHorizontal: 6 }]}
                onPress={() => setDeleteTarget(editing)}
              />
            )}
          </View>
          {!!(presetError || savedLibrary.error) && (
            <HudText accessibilityRole="alert" style={{ fontSize: 12, color: colors.danger }}>
              {presetError || savedLibrary.error}
            </HudText>
          )}
          {deleteTarget && (
            <View
              style={{
                gap: 6,
                padding: 8,
                borderWidth: 1,
                borderColor: colors.line2,
                borderRadius: 6,
              }}
            >
              <HudText style={{ fontSize: 12 }}>
                Delete “{deleteTarget.name}”? This removes the saved preset only; the droid’s lights
                stay as they are.
              </HudText>
              <View style={s.row}>
                <HudButton
                  label="Confirm delete preset"
                  disabled={saving}
                  style={s.smallButton}
                  onPress={remove}
                />
                <HudButton
                  label="Cancel delete"
                  style={s.smallButton}
                  onPress={() => setDeleteTarget(undefined)}
                />
              </View>
            </View>
          )}
          <HudText muted style={{ fontSize: 12 }}>
            Lights in preset
          </HudText>
          <View style={s.row}>
            {channelNames.map((label, index) => (
              <Pressable
                key={label}
                accessibilityRole="checkbox"
                accessibilityLabel={`Include ${label}`}
                accessibilityState={{ checked: selected[index] }}
                aria-checked={selected[index]}
                onPress={() => {
                  const next = selected.map((yes, i) => (i === index ? !yes : yes));
                  void replaceSelection(() => {
                    setSelected(next);
                    if (next.some(Boolean)) change(draftValues.current, next);
                  });
                }}
                style={{
                  flexBasis: '30%',
                  flexGrow: 1,
                  paddingVertical: 4,
                  minHeight: 28,
                  flexDirection: 'row',
                  gap: 4,
                }}
              >
                <HudText style={{ color: colors.primary, fontSize: 12 }}>
                  {selected[index] ? '✓' : '□'}
                </HudText>
                <HudText style={{ fontSize: 11 }}>{label}</HudText>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
