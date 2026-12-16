import { useState, useEffect } from 'react';
import type { Recipe, RecipeAction } from '../../core/automation.ts';
import type { AutomationPanelProps } from './protocolTypes.ts';
import { readSavedRecipes, saveSavedRecipe, deleteSavedRecipe } from './savedRecipes.ts';
export const initial: Recipe = {
  version: 1,
  name: 'Greeting',
  steps: [
    {
      id: 'step-1',
      atMs: 0,
      durationMs: 1000,
      action: { type: 'head', degrees: 0 },
    },
  ],
};
export const defaults: RecipeAction[] = [
  { type: 'forward', speed: 64 },
  {
    type: 'light-effect',
    values: [255, 0, 0, 255, 0, 0, 255, 255],
    selected: Array(8).fill(true),
    effect: { mode: 'pulse', periodMs: 1000, low: 0, high: 100, durationMs: null },
  },
  { type: 'dome-oscillate', from: 55, to: -55, halfCycleMs: 750 },
  { type: 'head', degrees: 0 },
  { type: 'drive', speed: 32, heading: 0 },
  { type: 'stance', action: 0 },
  { type: 'lights', values: [0, 0, 0, 0, 0, 0, 0, 0] },
  { type: 'audio', sector: 1609 },
  { type: 'animation', id: 7 },
  { type: 'wait' },
  {
    type: 'wait-event',
    event: {
      type: 'sample',
      field: 'attitude.yaw',
      operator: 'above',
      value: 0,
    },
    onTimeout: 'stop-run',
  },
];
export function useProtocolDraft({
  port,
  snapshot,
  onMessage,
}: Pick<AutomationPanelProps, 'port' | 'snapshot' | 'onMessage'>) {
  const [savedRecipes, setSavedRecipes] = useState(() => readSavedRecipes(port));
  const [recipe, setRecipe] = useState<Recipe>(initial);
  const [selected, setSelected] = useState(0);
  useEffect(() => {
    setSavedRecipes(readSavedRecipes(port));
  }, [port, snapshot.preferencesRevision]);
  const [stepText, setStepText] = useState(JSON.stringify(initial.steps[0], null, 2));
  const [preview, setPreview] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Recipe>();
  const [deleting, setDeleting] = useState(false);
  const attempt = async (fn: () => void | Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      onMessage(e instanceof Error ? e.message : String(e));
    }
  };
  const select = (next: Recipe, index = 0) => {
    const version = next.steps.some((s) =>
      ['light-effect', 'dome-oscillate', 'forward'].includes(s.action.type),
    )
      ? 2
      : next.version;
    setRecipe({ ...next, version });
    setSelected(index);
    setStepText(JSON.stringify(next.steps[index] || {}, null, 2));
    setPreview(false);
  };
  const save = () =>
    attempt(async () => {
      try {
        await saveSavedRecipe(port, recipe);
      } finally {
        setSavedRecipes(readSavedRecipes(port));
      }
      onMessage('Protocol saved.');
    });
  const confirmDelete = () =>
    void attempt(async () => {
      setDeleting(true);
      try {
        await deleteSavedRecipe(port, deleteTarget!);
        setDeleteTarget(undefined);
        onMessage('Saved protocol deleted.');
      } finally {
        setDeleting(false);
        setSavedRecipes(readSavedRecipes(port));
      }
    });
  return {
    recipe,
    setRecipe,
    selected,
    setSelected,
    stepText,
    setStepText,
    preview,
    setPreview,
    advanced,
    setAdvanced,
    select,
    save,
    attempt,
    saved: { savedRecipes, deleteTarget, setDeleteTarget, deleting, confirmDelete },
  };
}
export type ProtocolDraft = ReturnType<typeof useProtocolDraft>;
