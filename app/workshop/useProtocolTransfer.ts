import { useState } from 'react';
import { Platform } from 'react-native';
import {
  reviewRecipeFile,
  chooseRecipeFile,
  saveReviewedRecipeFile,
} from '../../core/automationFiles.ts';
import type { RecipeFileReview } from '../../core/automationFiles.ts';
import { serializeRecipe } from '../../core/automation.ts';
import type { Recipe } from '../../core/automation.ts';
import type { AppPort } from '../session/types.ts';
export function useProtocolTransfer(
  port: AppPort,
  recipe: Recipe,
  onMessage: (text: string) => void,
  attempt: (fn: () => void | Promise<void>) => Promise<void>,
) {
  const [transfer, setTransfer] = useState('');
  const [fileReview, setFileReview] = useState<{
    direction: 'import' | 'export';
    value: RecipeFileReview;
  }>();
  const [fileBusy, setFileBusy] = useState(false);
  const reviewImport = (text: string) => {
    const value = reviewRecipeFile(text);
    setTransfer(value.text);
    setFileReview({ direction: 'import', value });
    onMessage('Protocol validated for review. Your current draft is unchanged.');
  };
  const chooseImport = () => {
    if (!port.importLocalJson) return;
    setFileBusy(true);
    void chooseRecipeFile(() => port.importLocalJson!())
      .then((value) => {
        setTransfer(value.text);
        setFileReview({ direction: 'import', value });
        onMessage('Protocol validated for review. Use it as a draft, then save explicitly.');
      })
      .catch((e) => onMessage(String(e)))
      .finally(() => setFileBusy(false));
  };
  const reviewExport = () =>
    attempt(() => {
      const value = reviewRecipeFile(serializeRecipe(recipe));
      setTransfer(value.text);
      setFileReview({ direction: 'export', value });
      onMessage('Review the protocol, then choose Save JSON file.');
    });
  const saveExport = () => {
    if (fileReview?.direction !== 'export') return;
    const review = fileReview.value;
    setFileBusy(true);
    void saveReviewedRecipeFile(review, async (name, text) => {
      if (port.exportLocalJson) await port.exportLocalJson(name, text);
      else if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else throw new Error('Local file export is unavailable.');
    })
      .then(() => {
        setFileReview(undefined);
        onMessage(
          Platform.OS === 'web' && !port.exportLocalJson
            ? 'Protocol download requested.'
            : 'Protocol JSON file saved.',
        );
      })
      .catch((e) => onMessage(String(e)))
      .finally(() => setFileBusy(false));
  };
  return {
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
  };
}
export type ProtocolTransfer = ReturnType<typeof useProtocolTransfer>;
