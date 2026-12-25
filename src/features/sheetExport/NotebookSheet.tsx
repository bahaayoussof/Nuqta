import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { SettingsRow } from '@/components/SettingsRow';
import { todayIso } from '@/lib/dates';
import {
  canOpenNotebook,
  canShare,
  clearShareCopies,
  exportNotebook,
  openNotebook,
  readExportData,
  type SavedExport,
  SheetExportError,
  shareNotebook,
} from '@/services/sheetExport/sheetExportService';
import { createStyles, spacing, useColors } from '@/theme/tokens';

/**
 * Settings → "Your notebook as a sheet" (owner, Dec 25, version 2 of export-flow.png): one small
 * sheet with Import (opens the import screen) and Export, which saves straight away in the
 * remembered folder or asks for one the first time. The same sheet then says where the file went,
 * with Share and Open side by side, and Done and Change folder quieter. A failed save offers
 * another folder and Back, side by side (owner).
 */
export function NotebookSheet({
  visible,
  onClose,
  onImport,
}: {
  visible: boolean;
  onClose: () => void;
  onImport: () => void;
}) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useColors();
  const language = i18n.language === 'en' ? 'en' : 'ar';

  const contents = useQuery({
    queryKey: ['sheetExport', 'contents'],
    queryFn: async () => {
      const { persons, transactions } = await readExportData();
      return persons.length + transactions.length;
    },
    enabled: visible,
    networkMode: 'always',
    gcTime: 0,
  });
  const save = useMutation({
    mutationKey: ['sheetExport', 'save'],
    mutationFn: (pick: boolean) => exportNotebook(language, todayIso(), { pick }),
    networkMode: 'always',
  });
  const [saved, setSaved] = useState<SavedExport | null>(null);
  const [opens, setOpens] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const run = (pick: boolean) => {
    if (save.isPending) return;
    setNote(null);
    save.mutate(pick, {
      onSuccess: (outcome) => {
        // Closing the folder picker without a folder leaves the sheet as it was.
        if (outcome.status !== 'saved') return;
        setSaved(outcome);
        setOpens(null);
        void canOpenNotebook(outcome).then(setOpens);
      },
    });
  };

  // Every opening starts at the two choices; a share's copy goes with the sheet.
  const reset = () => {
    setSaved(null);
    setNote(null);
    save.reset();
    clearShareCopies();
  };
  const close = () => {
    if (save.isPending) return;
    reset();
    onClose();
  };
  const importNow = () => {
    reset();
    onImport();
  };

  const failed = save.error
    ? save.error instanceof SheetExportError
      ? save.error.category
      : 'write_failed'
    : null;

  if (failed && !saved) {
    const read = failed === 'read_failed';
    return (
      <BottomSheet
        visible={visible}
        title={t('settings:sheetExport.failedTitle')}
        closeAccessibilityLabel={t('settings:sheetExport.close')}
        onClose={close}
        message={t(read ? 'settings:sheetExport.readFailed' : 'settings:sheetExport.writeFailed')}
        primaryAction={{
          label: t(read ? 'settings:sheetExport.retry' : 'settings:sheetExport.pickAnother'),
          onPress: () => run(!read),
          loading: save.isPending,
        }}
        cancelLabel={t('settings:sheetExport.back')}
      />
    );
  }

  if (saved) {
    const share = canShare();
    const shareNow = async () => {
      setNote(null);
      try {
        await shareNotebook(saved, t('settings:sheetExport.shareTitle'));
      } catch {
        setNote(t('settings:sheetExport.shareFailed'));
      }
    };
    const openNow = async () => {
      setNote(null);
      try {
        await openNotebook(saved);
      } catch {
        setNote(t('settings:sheetExport.openFailed'));
      }
    };
    const buttons = [
      share ? { key: 'share', label: t('settings:sheetExport.share'), onPress: shareNow } : null,
      opens ? { key: 'open', label: t('settings:sheetExport.open'), onPress: openNow } : null,
    ].filter((b): b is NonNullable<typeof b> => b !== null);
    return (
      <BottomSheet
        visible={visible}
        title={t('settings:sheetExport.savedTitle')}
        subtitle={
          saved.folder
            ? t('settings:sheetExport.savedIn', { folder: saved.folder })
            : t('settings:sheetExport.savedInPicked')
        }
        closeAccessibilityLabel={t('settings:sheetExport.close')}
        onClose={close}
        errorText={note}
        confirm={
          buttons.length > 0 ? (
            <View style={styles.pair}>
              {buttons.map((b, i) => (
                <View key={b.key} style={styles.slot}>
                  <Button
                    label={b.label}
                    variant={i === 0 ? 'primary' : 'outline'}
                    height={PAIR_HEIGHT}
                    onPress={() => void b.onPress()}
                  />
                </View>
              ))}
            </View>
          ) : undefined
        }
        cancelLabel={t('settings:sheetExport.done')}
      >
        <SettingsRow icon="notebook" label={saved.fileName} singleLine />
        <SettingsRow
          icon="restore"
          label={t('settings:sheetExport.changeFolder')}
          caption={save.isPending ? t('settings:sheetExport.saving') : null}
          onPress={save.isPending ? undefined : () => run(true)}
        />
        {opens === false ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            {t('settings:sheetExport.noOpener')}
          </Text>
        ) : null}
      </BottomSheet>
    );
  }

  const empty = contents.data === 0;
  return (
    <BottomSheet
      visible={visible}
      title={t('settings:sheetExport.title')}
      closeAccessibilityLabel={t('settings:sheetExport.close')}
      onClose={close}
    >
      <SettingsRow
        icon="notebook"
        label={t('settings:sheetExport.import')}
        caption={t('settings:sheetExport.importCaption')}
        onPress={save.isPending ? undefined : importNow}
      />
      <SettingsRow
        icon="bill"
        label={t('settings:sheetExport.export')}
        caption={t(
          save.isPending
            ? 'settings:sheetExport.saving'
            : empty
              ? 'settings:sheetExport.exportEmpty'
              : 'settings:sheetExport.exportCaption',
        )}
        onPress={empty || save.isPending || !contents.isSuccess ? undefined : () => run(false)}
      />
    </BottomSheet>
  );
}

/** The sheets' two-button row height. */
const PAIR_HEIGHT = 48;

const useStyles = createStyles((t) => ({
  pair: { flexDirection: 'row', gap: spacing.space3 },
  slot: { flex: 1 },
  note: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    paddingHorizontal: spacing.space4,
    paddingBottom: spacing.space3,
    alignSelf: 'flex-start',
  },
}));
