import { ProtocolStepEditor } from './ProtocolStepEditor.tsx';
import { moveRecipeStep, serializeRecipe } from '../../core/automation.ts';
import type { Recipe } from '../../core/automation.ts';
import { defaults } from './useProtocolDraft.ts';
import type { ProtocolDraft } from './useProtocolDraft.ts';
import { View, Text } from './primitives.tsx';
import { ProtocolButton, ProtocolField } from './ProtocolControls.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import { makeStyles } from './protocolStyles.ts';
export function ProtocolTimeline({
  draft,
  onMessage,
}: {
  draft: ProtocolDraft;
  onMessage: (text: string) => void;
}) {
  const s = useThemedStyles(makeStyles);
  const {
    recipe,
    setRecipe,
    selected,
    setSelected,
    stepText,
    setStepText,
    advanced,
    setAdvanced,
    select,
    attempt,
    setPreview,
  } = draft;
  return (
    <>
      {' '}
      <Text style={s.title}>Timeline and selected step</Text>
      <Text>
        Move earlier/later arranges the listed actions sequentially from 0 ms and updates their
        start times. Use the step inspector for parallel timing.
      </Text>
      {recipe.steps.map((step, index) => (
        <ProtocolButton
          key={step.id}
          title={`${index + 1}. ${step.action.type} · ${step.atMs} ms · ${step.durationMs} ms × ${step.repeat || 1}`}
          onPress={() => {
            setSelected(index);
            setStepText(JSON.stringify(step, null, 2));
          }}
        />
      ))}
      <View style={s.row}>
        {defaults.map((action) => (
          <ProtocolButton
            key={action.type}
            title={`Add ${action.type}`}
            onPress={() => {
              const step = {
                id: `step-${Date.now()}-${recipe.steps.length}`,
                atMs: recipe.steps.reduce(
                  (end, item) => Math.max(end, item.atMs + item.durationMs * (item.repeat || 1)),
                  0,
                ),
                durationMs: 1000,
                action: JSON.parse(JSON.stringify(action)),
              };
              select({ ...recipe, steps: [...recipe.steps, step] }, recipe.steps.length);
            }}
          />
        ))}
      </View>
      {!!recipe.steps.length && (
        <>
          <ProtocolStepEditor
            key={JSON.stringify(recipe.steps[selected])}
            step={recipe.steps[selected]}
            onApply={(step) => {
              const steps = [...recipe.steps];
              steps[selected] = step;
              const next = { ...recipe, version: 2 as const, steps };
              serializeRecipe(next);
              select(next, selected);
            }}
          />
          <ProtocolButton
            title={advanced ? 'Hide advanced JSON' : 'Advanced JSON'}
            onPress={() => setAdvanced(!advanced)}
          />
          {advanced && (
            <>
              <ProtocolField
                label="Selected step JSON"
                value={stepText}
                onChange={setStepText}
                multiline
              />
              <ProtocolButton
                title="Apply step to draft"
                onPress={() =>
                  attempt(() => {
                    const steps = [...recipe.steps];
                    steps[selected] = JSON.parse(stepText);
                    const next = { ...recipe, steps };
                    const version = next.steps.some((s) =>
                      ['light-effect', 'dome-oscillate', 'forward'].includes(s.action.type),
                    )
                      ? 2
                      : next.version;
                    const updated: Recipe = { ...next, version };
                    serializeRecipe(updated);
                    setRecipe(updated);
                    setPreview(false);
                    onMessage('Step applied to draft; save to retain it.');
                  })
                }
              />
            </>
          )}
          <View style={s.row}>
            <ProtocolButton
              title="Move step earlier"
              disabled={selected === 0}
              onPress={() => {
                attempt(() => select(moveRecipeStep(recipe, selected, -1), selected - 1));
              }}
            />
            <ProtocolButton
              title="Move step later"
              disabled={selected >= recipe.steps.length - 1}
              onPress={() => {
                attempt(() => select(moveRecipeStep(recipe, selected, 1), selected + 1));
              }}
            />
            <ProtocolButton
              title="Remove selected step from draft"
              onPress={() =>
                select({
                  ...recipe,
                  steps: recipe.steps.filter((_, i) => i !== selected),
                })
              }
            />
          </View>
        </>
      )}
    </>
  );
}
