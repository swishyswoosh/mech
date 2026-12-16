import { readFloatResponse } from '../../core/controlValues.ts';
import { commands } from '../../core/index.ts';
import { useThemedStyles } from '../theme/useColors.ts';
import { FineControlAction, FineControlField } from './FineControlFields.tsx';
import { makeFineControlStyles } from './fineControlStyles.ts';
import { Text, View } from './primitives.tsx';
import type { FineControlsModel } from './useFineControls.ts';
export function FineStanceControls({ model }: { model: FineControlsModel }) {
  const { snapshot, execute } = model.environment;
  const { ready, act, send } = model.actions;
  const { headReading, setHeadReading, legReading, setLegReading, leg, setLeg } = model.readbacks;
  const s = useThemedStyles(makeFineControlStyles);
  return (
    <>
      <View style={{ gap: 5 }}>
        <FineControlAction
          title="Query dome position"
          disabled={!ready}
          run={() =>
            void act(async () =>
              setHeadReading(
                `${readFloatResponse(await execute(commands.getHead()))}° · ${new Date().toLocaleTimeString()}`,
              ),
            )
          }
        />
        <Text style={{ fontSize: 13 }}>
          Streamed dome: {snapshot.sensors?.values.headAngle ?? '—'} raw wire angle. Queried dome:{' '}
          {headReading}
        </Text>
      </View>
      <View style={{ gap: 5 }}>
        <FineControlAction
          title="Query shoulder cam position"
          disabled={!ready}
          run={() =>
            void act(async () =>
              setLegReading(
                `${readFloatResponse(await execute(commands.getLeg()))}° · ${new Date().toLocaleTimeString()}`,
              ),
            )
          }
        />
        <Text style={{ fontSize: 13 }}>Queried shoulder cam: {legReading}</Text>
      </View>
      <Text>
        Query values are timestamped snapshots; refresh explicitly.{' '}
        {ready ? '' : 'Disconnected readings are stale.'}
      </Text>
      <Text>
        Head behavior controls firmware tracking; no camera or person detection is implied.
      </Text>
      <View style={s.row}>
        <FineControlAction
          title="Non-tracking head behavior"
          disabled={!ready}
          run={() => send(() => commands.headTracking(false))}
        />
        <FineControlAction
          title="Tracking head behavior"
          disabled={!ready}
          run={() => send(() => commands.headTracking(true))}
        />
      </View>
      <View style={s.row}>
        <FineControlField label="Advanced shoulder cam target degrees" value={leg} set={setLeg} />
        <FineControlAction
          title="Apply shoulder cam target"
          disabled={!ready}
          run={() =>
            send(() => {
              const n = Number(leg);
              if (!leg.trim() || !Number.isFinite(n)) throw new Error('Enter a valid cam angle.');
              return commands.leg(n);
            })
          }
        />
      </View>
      <Text>0 to 338.700012°. One shared stance mechanism.</Text>
    </>
  );
}
