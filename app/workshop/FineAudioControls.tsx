import { commands } from '../../core/index.ts';
import { useThemedStyles } from '../theme/useColors.ts';
import { FineControlAction } from './FineControlFields.tsx';
import { makeFineControlStyles } from './fineControlStyles.ts';
import { Text, View } from './primitives.tsx';
import type { FineControlsModel } from './useFineControls.ts';
export function FineAudioControls({ model }: { model: FineControlsModel }) {
  const { execute } = model.environment;
  const { ready, act, send } = model.actions;
  const { readVolume, setReadVolume } = model.readbacks;
  const s = useThemedStyles(makeFineControlStyles);
  return (
    <>
      <Text style={s.heading}>Audio feedback</Text>
      <View style={s.row}>
        <FineControlAction
          title="Read audio volume"
          disabled={!ready}
          run={() =>
            void act(async () => {
              const response = (await execute(commands.getVolume())) as {
                data: Uint8Array;
              };
              if (response.data.length !== 1) throw new Error('Expected one volume byte');
              setReadVolume(`${response.data[0]} / 255 · ${new Date().toLocaleTimeString()}`);
            })
          }
        />
        <Text>Reported volume: {readVolume}</Text>
        <FineControlAction
          title="Stop all audio"
          disabled={!ready}
          run={() => send(commands.stopAudio)}
        />
      </View>
      <Text>
        Search named droid-stored sounds in the Sounds library. Playback uses vetted default mode 0;
        other mode meanings are unverified.
      </Text>
    </>
  );
}
