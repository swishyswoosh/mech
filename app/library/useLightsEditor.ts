import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import type { ControllerSession } from '../session/ControllerSession.ts';
import { usePreferenceRevision } from '../session/hooks.ts';
import type { Command } from '../../core/index.ts';
import { lightPreset } from '../library/lights.ts';
import { LightUpdates } from '../library/LightUpdates.ts';
import { LightEffectPlayer } from '../library/LightEffectPlayer.ts';
import { DEFAULT_LIGHT_EFFECT, validateLightEffect } from '../../core/lightEffects.ts';
import type { LightEffectSettings } from '../../core/lightEffects.ts';
import {
  readLightPresets,
  saveLightPreset,
  deleteLightPreset,
  LIGHT_PRESETS_KEY,
} from '../library/lightPresets.ts';
import type { SavedLightPreset } from '../library/lightPresets.ts';

export function useLightsEditor({
  session,
  ready,
  execute,
  notify,
}: {
  session: ControllerSession;
  ready: boolean;
  execute: (command: Command) => Promise<unknown>;
  notify: (text: string) => void;
}) {
  const [values, setValues] = useState(() => lightPreset('Idle'));
  const [selected, setSelected] = useState(() => Array(8).fill(true) as boolean[]);
  const [tab, setTab] = useState('front');
  const [name, setName] = useState('');
  const [effect, setEffect] = useState<LightEffectSettings>(() => ({ ...DEFAULT_LIGHT_EFFECT }));
  const [effectActive, setEffectActive] = useState(false);
  const [effectValid, setEffectValid] = useState(true);
  const [previewValues, setPreviewValues] = useState<number[] | null>(null);
  const [switching, setSwitching] = useState(false);
  const switchingRef = useRef(false);
  const [savedLibrary, setSavedLibrary] = useState(() =>
    readLightPresets((key) => session.loadPreference(key)),
  );
  const preferenceRevision = usePreferenceRevision(session);
  useEffect(() => {
    setSavedLibrary(readLightPresets((key) => session.loadPreference(key)));
  }, [session, preferenceRevision]);
  const [editingId, setEditingId] = useState<string>();
  const [deleteTarget, setDeleteTarget] = useState<SavedLightPreset>();
  const [presetPage, setPresetPage] = useState(0);
  const [presetError, setPresetError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const editorGeneration = useRef(0);
  const latestDraft = useRef({ name, values, selected, effect, editingId });
  latestDraft.current = { name, values, selected, effect, editingId };
  const saved = savedLibrary.presets;
  const editing = saved.find((item) => item.id === editingId);
  const pageCount = Math.ceil(saved.length / 4);
  const page = Math.min(presetPage, Math.max(0, pageCount - 1));
  const dirty =
    !!editing &&
    (name !== editing.name ||
      values.some((v, i) => v !== editing.values[i]) ||
      selected.some((v, i) => v !== editing.selected[i]) ||
      JSON.stringify(effect) !== JSON.stringify(editing.effect));
  const { width, height } = useWindowDimensions();
  const [chooserSize, setChooserSize] = useState({ width: 480, height: 180 });
  const low = width > height && height < 600;
  const draftValues = useRef(values);
  draftValues.current = values;
  const latest = useRef({ ready, execute, notify });
  latest.current = { ready, execute, notify };
  const effectPlayer = useMemo(
    () =>
      new LightEffectPlayer(session, setPreviewValues, (active) => {
        setEffectActive(active);
        if (!active) setPreviewValues(null);
      }),
    [session],
  );
  useEffect(
    () => () => {
      void effectPlayer.cancel().catch((error) => latest.current.notify(String(error)));
    },
    [effectPlayer],
  );
  const effectSettings = useRef(effect);
  effectSettings.current = effect;
  const updates = useMemo(
    () =>
      new LightUpdates(
        (command) => {
          session.assertManualSource(command);
          return latest.current.execute(command);
        },
        () => latest.current.ready && session.store.getSnapshot().safety.canControl,
        (error) => latest.current.notify(String(error)),
      ),
    [session],
  );
  useEffect(() => {
    const remove = session.registerCancel(() => updates.cancel());
    return () => {
      updates.cancel();
      remove();
    };
  }, [session, updates]);
  useEffect(() => {
    if (!ready) updates.cancel();
  }, [ready, updates]);
  const change = (next: number[], channels: boolean[]) => {
    draftValues.current = next;
    setValues(next);
    try {
      if (effectPlayer.running) effectPlayer.update(next, channels, effectSettings.current);
      else if (effectSettings.current.mode === 'steady') updates.set(next, channels);
    } catch (error) {
      notify(String(error));
    }
  };
  const replaceSelection = async (action: () => void) => {
    if (switchingRef.current) return;
    switchingRef.current = true;
    setSwitching(true);
    updates.cancel();
    try {
      await effectPlayer.cancel();
      action();
    } catch (error) {
      notify(String(error));
    } finally {
      switchingRef.current = false;
      setSwitching(false);
    }
  };
  const changeEffect = (next: LightEffectSettings) => {
    try {
      validateLightEffect(next);
      // Preserve the editor's value identity so validation does not reset partial decimal input.
      if (next.mode === 'steady' && effectPlayer.running) {
        void replaceSelection(() => {
          effectSettings.current = next;
          setEffect(next);
          updates.set(draftValues.current, mask);
        });
      } else {
        if (effectPlayer.running) effectPlayer.update(draftValues.current, mask, next);
        effectSettings.current = next;
        setEffect(next);
      }
    } catch (error) {
      notify(String(error));
    }
  };
  const startEffect = () => {
    if (switchingRef.current || !effectValid) return;
    updates.cancel();
    void effectPlayer
      .start(draftValues.current, mask, effectSettings.current)
      .catch((error) => latest.current.notify(String(error)));
  };
  const editLights = (next: number[], channels: boolean[]) => {
    setSelected((current) => current.map((included, index) => included || channels[index]));
    change(next, channels);
  };
  const update = (index: number, value: number) =>
    editLights(
      draftValues.current.map((old, i) => (i === index ? value : old)),
      mask,
    );
  const persist = async (presets: SavedLightPreset[]) => {
    if (savedLibrary.error) throw new Error(savedLibrary.error);
    await session.savePreference(LIGHT_PRESETS_KEY, JSON.stringify({ version: 2, presets }));
    setSavedLibrary(readLightPresets((key) => session.loadPreference(key)));
    setPresetError('');
  };
  const save = async (asNew = false) => {
    if (pending.current || !effectValid) return;
    pending.current = true;
    setSaving(true);
    const generation = editorGeneration.current;
    try {
      const next = saveLightPreset(
        saved,
        { name, values, selected, effect },
        asNew ? undefined : editing?.id,
      );
      await persist(next.presets);
      if (editorGeneration.current === generation) {
        setEditingId(next.saved.id);
        if (latestDraft.current.name === name) setName(next.saved.name);
        setPresetPage(Math.floor(next.presets.findIndex((item) => item.id === next.saved.id) / 4));
      }
      notify(`${next.saved.name} saved.`);
    } catch (error) {
      setPresetError(String(error));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  const load = (preset: SavedLightPreset) =>
    replaceSelection(() => {
      editorGeneration.current++;
      effectSettings.current = preset.effect;
      setEffect(preset.effect);
      setEffectValid(true);
      change([...preset.values], [...preset.selected]);
      setSelected([...preset.selected]);
      setName(preset.name);
      setEditingId(preset.id);
      setDeleteTarget(undefined);
      setPresetError('');
    });
  const fresh = () => {
    editorGeneration.current++;
    setEditingId(undefined);
    setName('');
    setDeleteTarget(undefined);
    setPresetError('');
  };
  const remove = async () => {
    if (!deleteTarget || pending.current) return;
    pending.current = true;
    setSaving(true);
    const generation = editorGeneration.current;
    try {
      await persist(deleteLightPreset(saved, deleteTarget.id));
      if (
        editorGeneration.current === generation &&
        latestDraft.current.editingId === deleteTarget.id
      ) {
        const current = latestDraft.current;
        if (
          current.name === name &&
          current.values === values &&
          current.selected === selected &&
          current.effect === effect
        )
          fresh();
        else setEditingId(undefined);
      }
      setDeleteTarget((current) => (current?.id === deleteTarget.id ? undefined : current));
      notify(`${deleteTarget.name} deleted from saved presets.`);
    } catch (error) {
      setPresetError(String(error));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  const tabs = [
    { id: 'front', label: 'Front dome', channels: [0, 1, 2] },
    { id: 'front-readout', label: 'Front readout', channels: [6] },
    { id: 'projector', label: 'Projector', channels: [7] },
    { id: 'rear', label: 'Rear dome', channels: [3, 4, 5] },
    { id: 'rear-readout', label: 'Rear readout', channels: [6] },
    { id: 'presets', label: 'Presets', channels: [0, 1, 2, 3, 4, 5, 6, 7] },
  ];
  const active = tabs.find((item) => item.id === tab)!;
  const dome = tab === 'front' || tab === 'rear';
  const offset = tab === 'rear' ? 3 : 0;
  const narrow = width < 600;
  const stackChooser = narrow || (!low && chooserSize.width < 440);
  const readout = tab === 'front-readout' || tab === 'rear-readout';
  const fixedIndex = readout ? 6 : 7;
  const channelNames = [
    'Front red',
    'Front green',
    'Front blue',
    'Rear red',
    'Rear green',
    'Rear blue',
    'Readouts',
    'Projector',
  ];
  const mask = selected.map(
    (yes, index) => active.channels.includes(index) && (tab !== 'presets' || yes),
  );
  const tabKey = (event: React.KeyboardEvent<HTMLElement>) => {
    const index = tabs.findIndex((item) => item.id === tab);
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % tabs.length;
        break;
      case 'ArrowLeft':
        next = (index + tabs.length - 1) % tabs.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = tabs.length - 1;
        break;
      default:
        return;
    }
    if (next < 0) return;
    event.preventDefault();
    void replaceSelection(() => setTab(tabs[next].id));
    (
      event.currentTarget.closest('[role="tablist"]')?.querySelectorAll('[role="tab"]')[
        next
      ] as HTMLElement
    )?.focus();
  };
  return {
    layout: { low, narrow, width, chooserSize, setChooserSize, stackChooser },
    navigation: { tabs, tab, switching, replaceSelection, setTab, tabKey },
    channels: {
      selected,
      previewValues,
      values,
      change,
      setSelected,
      channelNames,
      draftValues,
      dome,
      offset,
      editLights,
      mask,
      update,
      fixedIndex,
      readout,
    },
    presets: {
      fresh,
      active,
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
    },
    effects: {
      effectSettings,
      setEffect,
      setEffectValid,
      effectValid,
      effect,
      changeEffect,
      effectActive,
      startEffect,
    },
  };
}
