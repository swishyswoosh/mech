import React from 'react';
import { Platform } from 'react-native';
import { parseRecipe } from '../../core/automation.ts';
import type { AppPort } from '../session/types.ts';
import type { ProtocolDraft } from './useProtocolDraft.ts';
import type { ProtocolTransfer } from './useProtocolTransfer.ts';
import { View, Text } from './primitives.tsx';
import { ProtocolButton, ProtocolField } from './ProtocolControls.tsx';
import { useThemedStyles } from '../theme/useColors.ts';
import { makeStyles } from './protocolStyles.ts';
export function ProtocolFiles({
  port,
  draft,
  files,
  onMessage,
}: {
  port: AppPort;
  draft: ProtocolDraft;
  files: ProtocolTransfer;
  onMessage: (text: string) => void;
}) {
  const s = useThemedStyles(makeStyles);
  const { select, attempt } = draft;
  const {
    transfer,
    setTransfer,
    fileReview,
    setFileReview,
    fileBusy,
    setFileBusy,
    reviewImport,
    chooseImport,
    reviewExport,
    saveExport,
  } = files;
  return (
    <>
      {' '}
      <ProtocolButton title="Review JSON export" onPress={reviewExport} disabled={fileBusy} />
      <ProtocolField
        label="Import or export JSON"
        value={transfer}
        onChange={setTransfer}
        multiline
      />
      <Text>
        File import opens a review first. Using it as a draft does not save locally or run it.
        Export writes only the reviewed snapshot after Save JSON file.
      </Text>
      {port.importLocalJson && (
        <ProtocolButton title="Choose JSON file" onPress={chooseImport} disabled={fileBusy} />
      )}
      {Platform.OS === 'web' &&
        React.createElement('input', {
          type: 'file',
          accept: '.json,application/json',
          'aria-label': 'Import protocol file',
          disabled: fileBusy,
          onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 200000) {
              onMessage('Protocol file too large; maximum 200000 bytes.');
              return;
            }
            setFileBusy(true);
            void file
              .text()
              .then((text) => attempt(() => reviewImport(text)))
              .catch((e) => onMessage(String(e)))
              .finally(() => setFileBusy(false));
          },
        })}
      <ProtocolButton
        title="Review import JSON"
        disabled={fileBusy}
        onPress={() => attempt(() => reviewImport(transfer))}
      />
      {fileReview && (
        <View style={s.card}>
          <Text style={s.title}>Review protocol {fileReview.direction}</Text>
          <Text>
            {fileReview.value.recipe.name} · version {fileReview.value.recipe.version} ·{' '}
            {fileReview.value.steps} steps. Import and export do not send droid commands.
          </Text>
          <Text selectable>{fileReview.value.text}</Text>
          {fileReview.direction === 'import' ? (
            <ProtocolButton
              title="Use reviewed actions as draft"
              disabled={fileBusy}
              onPress={() => {
                select(parseRecipe(fileReview.value.text));
                setFileReview(undefined);
                onMessage(
                  'Reviewed actions copied to draft. Use Save draft to retain them locally.',
                );
              }}
            />
          ) : (
            <ProtocolButton title="Save JSON file" disabled={fileBusy} onPress={saveExport} />
          )}
          <ProtocolButton
            title="Cancel file review"
            disabled={fileBusy}
            onPress={() => setFileReview(undefined)}
          />
        </View>
      )}
    </>
  );
}
