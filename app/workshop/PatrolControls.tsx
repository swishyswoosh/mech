import type { AutomationPanelProps } from './protocolTypes.ts';
import type { useProtocolPlayback } from './useProtocolPlayback.ts';
import { View, Text } from './primitives.tsx';
import { ProtocolButton, ProtocolField } from './ProtocolControls.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import { makeStyles } from './protocolStyles.ts';
export function PatrolControls({
  snapshot,
  onMessage,
  playback,
  patrol,
}: Pick<AutomationPanelProps, 'snapshot' | 'onMessage'> & {
  playback: ReturnType<typeof useProtocolPlayback>;
  patrol: {
    patrolDuration: string;
    setPatrolDuration: (value: string) => void;
    patrolRepeats: string;
    setPatrolRepeats: (value: string) => void;
    patrolId: number;
    setPatrolId: (value: number) => void;
  };
}) {
  const s = useThemedStyles(makeStyles);
  const { busy, play, runner } = playback;
  const {
    patrolDuration,
    setPatrolDuration,
    patrolRepeats,
    setPatrolRepeats,
    patrolId,
    setPatrolId,
  } = patrol;
  return (
    <>
      {' '}
      <Text style={s.title}>Supervised local patrol</Text>
      <Text>
        Finite built-in patrol requests; movement content unknown. This routine does not follow the
        drawing or avoid obstacles.
      </Text>
      <View style={s.row}>
        {[
          [30, 'Patrolling'],
          [28, 'Alarm'],
          [29, 'Hit'],
        ].map(([id, name]) => (
          <ProtocolButton
            key={id}
            title={`${patrolId === id ? 'Selected: ' : ''}${name} (${id})`}
            onPress={() => setPatrolId(Number(id))}
          />
        ))}
      </View>
      <View style={s.row}>
        <ProtocolField
          label="Patrol action duration ms"
          value={patrolDuration}
          onChange={setPatrolDuration}
        />
        <ProtocolField
          label="Patrol repetitions"
          value={patrolRepeats}
          onChange={setPatrolRepeats}
        />
      </View>
      <ProtocolButton
        title="Start supervised patrol and replace sources"
        disabled={snapshot.state !== 'ready' || busy}
        onPress={() =>
          play({
            version: 1,
            name: 'Supervised patrol',
            steps: [
              {
                id: 'patrol',
                atMs: 0,
                durationMs: Number(patrolDuration),
                repeat: Number(patrolRepeats),
                action: { type: 'animation', id: patrolId },
              },
            ],
          })
        }
      />
      <ProtocolButton
        title="Abort patrol"
        disabled={!busy}
        onPress={() => {
          void runner.cancel().catch((e) => onMessage(String(e)));
        }}
      />
    </>
  );
}
