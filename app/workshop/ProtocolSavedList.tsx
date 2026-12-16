import { parseRecipe, serializeRecipe } from '../../core/automation.ts';
import type { ProtocolDraft } from './useProtocolDraft.ts';
import { View, Text } from './primitives.tsx';
import { ProtocolButton } from './ProtocolControls.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import { makeStyles } from './protocolStyles.ts';
export function ProtocolSavedList({ draft }: { draft: ProtocolDraft }) {
  const s = useThemedStyles(makeStyles);
  const {
    select,
    saved: { savedRecipes, deleteTarget, setDeleteTarget, deleting, confirmDelete },
  } = draft;
  return (
    <>
      {' '}
      {savedRecipes.error && <Text accessibilityRole="alert">{savedRecipes.error}</Text>}
      {savedRecipes.recipes.map((item, index) => (
        <View key={index} style={s.row}>
          <ProtocolButton
            title={`Open ${item.name}`}
            onPress={() => select(parseRecipe(serializeRecipe(item)))}
          />
          <ProtocolButton
            title={`Delete ${item.name}`}
            disabled={!!savedRecipes.error || deleting}
            onPress={() => setDeleteTarget(parseRecipe(serializeRecipe(item)))}
          />
        </View>
      ))}
      {deleteTarget && (
        <View style={s.card}>
          <Text>
            Delete saved protocol “{deleteTarget.name}”? The open draft and exported files are kept.
          </Text>
          <View style={s.row}>
            <ProtocolButton
              title="Cancel deletion"
              disabled={deleting}
              onPress={() => setDeleteTarget(undefined)}
            />
            <ProtocolButton
              title="Confirm delete protocol"
              disabled={deleting}
              onPress={confirmDelete}
            />
          </View>
        </View>
      )}
    </>
  );
}
