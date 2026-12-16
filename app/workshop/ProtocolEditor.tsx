import { PanicPreset } from './PanicPreset.tsx';
import { ProtocolFiles } from './ProtocolFiles.tsx';
import { ProtocolTimeline } from './ProtocolTimeline.tsx';
import { ProtocolSavedList } from './ProtocolSavedList.tsx';
import { initial } from './useProtocolDraft.ts';
import type { ProtocolDraft } from './useProtocolDraft.ts';
import type { ProtocolTransfer } from './useProtocolTransfer.ts';
import type { useProtocolPlayback } from './useProtocolPlayback.ts';
import type { AutomationPanelProps } from './protocolTypes.ts';
import { recipeTimeline } from '../../core/automation.ts';
import { View, Text } from './primitives.tsx';
import { ProtocolButton, ProtocolField } from './ProtocolControls.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import { makeStyles } from './protocolStyles.ts';
export function ProtocolEditor({
  port,
  snapshot,
  onMessage,
  draft,
  files,
  playback,
}: Pick<AutomationPanelProps, 'port' | 'snapshot' | 'onMessage'> & {
  draft: ProtocolDraft;
  files: ProtocolTransfer;
  playback: ReturnType<typeof useProtocolPlayback>;
}) {
  const s = useThemedStyles(makeStyles);
  const {
    recipe,
    setRecipe,
    select,
    save,
    preview,
    setPreview,
    attempt,
    saved: { savedRecipes },
  } = draft;
  const { busy, play, runner } = playback;
  return (
    <>
      {' '}
      <PanicPreset
        port={port}
        snapshot={snapshot}
        busy={busy}
        play={play}
        customize={select}
        stop={() => runner.cancel()}
        onMessage={onMessage}
      />
      <Text style={s.title}>Protocol</Text>
      <Text>
        Run protocol stops current sources and may move the droid. Editing changes only the draft.
        All durations are requested bounds; droid responses and Bluetooth latency affect timing.
      </Text>
      <View style={s.row}>
        <ProtocolButton
          title="New protocol"
          onPress={() => select({ ...initial, name: 'Untitled', steps: [] })}
        />
        <ProtocolButton
          title="Duplicate"
          onPress={() => select({ ...recipe, name: recipe.name + ' copy' })}
        />
      </View>
      <ProtocolSavedList draft={draft} />
      <ProtocolField
        label="Name"
        value={recipe.name}
        onChange={(name) => {
          setRecipe({ ...recipe, name });
          setPreview(false);
        }}
      />
      <ProtocolTimeline draft={draft} onMessage={onMessage} />
      <View style={s.row}>
        <ProtocolButton title="Save protocol" onPress={save} disabled={!!savedRecipes.error} />
        <ProtocolButton
          title="Preview timeline (no movement)"
          onPress={() =>
            attempt(() => {
              recipeTimeline(recipe);
              setPreview(true);
            })
          }
        />
        <ProtocolButton
          title="Run protocol"
          disabled={snapshot.state !== 'ready' || busy}
          onPress={() => play(recipe)}
        />
        <ProtocolButton
          title="Abort run"
          disabled={!busy}
          onPress={() => {
            void runner.cancel().catch((e) => onMessage(String(e)));
          }}
        />
      </View>
      {preview &&
        recipeTimeline(recipe).map((step, index) => (
          <Text key={index}>
            {step.atMs}–{step.endMs} ms · {step.id} · {step.action.type} · repetition{' '}
            {step.iteration + 1}
          </Text>
        ))}
      <Text>
        Event waits consume live decoded samples or command acknowledgements. Set durationMs to the
        bounded wait window and onTimeout to stop-run or fail-run; both stop the droid and discard
        future cues on timeout. An early match retains the declared timeline boundary. Same-time
        actions may run in parallel; place dependent actions at the window end. Threshold values use
        raw wire units; acknowledgements do not prove physical completion. Droid-RAM light frames
        use the separate on-droid light actions panel. Mixed actions run locally. Wait steps are
        finite delays.
      </Text>
      <ProtocolFiles port={port} draft={draft} files={files} onMessage={onMessage} />
    </>
  );
}
