import { useState } from 'react';
import { View, Text } from './primitives.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import { makeStyles } from './protocolStyles.ts';
import type { AutomationPanelProps } from './protocolTypes.ts';
import { useProtocolDraft } from './useProtocolDraft.ts';
import { useProtocolPlayback } from './useProtocolPlayback.ts';
import { useProtocolTransfer } from './useProtocolTransfer.ts';
import { ProtocolEditor } from './ProtocolEditor.tsx';
import { PatrolControls } from './PatrolControls.tsx';
export function AutomationPanels(props: AutomationPanelProps) {
  const s = useThemedStyles(makeStyles);
  const draft = useProtocolDraft(props);
  const playback = useProtocolPlayback(props);
  const files = useProtocolTransfer(props.port, draft.recipe, props.onMessage, draft.attempt);
  const [patrolDuration, setPatrolDuration] = useState('3000');
  const [patrolRepeats, setPatrolRepeats] = useState('1');
  const [patrolId, setPatrolId] = useState(30);
  const { run } = playback;
  return (
    <View style={s.card}>
      {run && (
        <Text accessibilityLiveRegion="polite">
          {run.name} · {run.status} {run.step || ''} {run.error || ''}
        </Text>
      )}
      {props.kind === 'sequences' ? (
        <ProtocolEditor {...props} draft={draft} playback={playback} files={files} />
      ) : (
        <PatrolControls
          {...props}
          playback={playback}
          patrol={{
            patrolDuration,
            setPatrolDuration,
            patrolRepeats,
            setPatrolRepeats,
            patrolId,
            setPatrolId,
          }}
        />
      )}
    </View>
  );
}
