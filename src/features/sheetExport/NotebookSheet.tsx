import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { displayFileName } from '@/features/sheetExport/exportFolder';
import { exportFileName } from '@/features/sheetExport/notebookExport';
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
 * Settings → "بياناتك" → "تصدير الشيت" (Zaki, Dec 25, look B): the row saves straight away, in the
 * remembered folder or one asked for the first time; there is no small sheet in between. While it
 * saves, the row says so and a second tap does nothing. Then one sheet says what happened: the file
 * and its folder in one card with a small "Change", Share and Open side by side, ✕ to close (no
 * Done); or, when it failed, the same frame with another folder and Back side by side. Leaving the
 * folder picker without a folder shows nothing.
 */
export function useNotebookExport(): {
  exportRow: { caption: string | null; onPress: (() => void) | undefined };
  refresh: () => void;
  sheet: ReactNode;
} {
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
    networkMode: 'always',
    gcTime: 0,
  });
  const save = useMutation({
    mutationKey: ['sheetExport', 'save'],
    mutationFn: (pick: boolean) => exportNotebook(language, todayIso(), { pick }),
    networkMode: 'always',
  });
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<SavedExport | null>(null);
  const [opens, setOpens] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const run = (pick: boolean) => {
    if (save.isPending) return;
    setNote(null);
    save.mutate(pick, {
      onSuccess: (outcome) => {
        // No folder picked: an open "saved" sheet stays as it was; otherwise nothing shows.
        if (outcome.status !== 'saved') {
          if (!saved) setOpen(false);
          return;
        }
        setSaved(outcome);
        setOpens(null);
        setOpen(true);
        void canOpenNotebook(outcome).then(setOpens);
      },
      onError: () => {
        setSaved(null);
        setOpen(true);
      },
    });
  };
  // The row: a fresh export each time, from nothing on screen.
  const exportNow = () => {
    if (save.isPending) return;
    setSaved(null);
    save.reset();
    run(false);
  };
  // A share's copy goes with the sheet. What it showed stays until the next export, so that it
  // slides out as it was.
  const close = () => {
    if (save.isPending) return;
    setOpen(false);
    clearShareCopies();
  };

  const empty = contents.data === 0;
  const exportRow = {
    caption:
      save.isPending && !open
        ? t('settings:sheetExport.saving')
        : empty
          ? t('settings:sheetExport.exportEmpty')
          : null,
    onPress: empty || save.isPending || !contents.isSuccess ? undefined : exportNow,
  };
  const refresh = () => void contents.refetch();
  const visible = open;

  const failure = save.error
    ? save.error instanceof SheetExportError
      ? save.error
      : new SheetExportError('write_failed', save.error)
    : null;

  return { exportRow, refresh, sheet: renderSheet() };

  function renderSheet(): ReactNode {
    if (failure && !saved) {
      const read = failure.category === 'read_failed';
      return (
        <BottomSheet
          visible={visible}
          title={t('settings:sheetExport.failedTitle')}
          titleIcon={<Icon name="dangerCircle" size={TITLE_ICON} color={colors.error} />}
          closeAccessibilityLabel={t('settings:sheetExport.close')}
          onClose={close}
          card={false}
          confirm={
            <Pair
              buttons={[
                {
                  key: 'again',
                  label: t(
                    read ? 'settings:sheetExport.retry' : 'settings:sheetExport.pickAnother',
                  ),
                  onPress: () => run(!read),
                  loading: save.isPending,
                },
                { key: 'back', label: t('settings:sheetExport.back'), onPress: close },
              ]}
            />
          }
        >
          <FileCard
            name={exportFileName(language, todayIso())}
            problem={t(
              read
                ? 'settings:sheetExport.notRead'
                : failure.folder
                  ? 'settings:sheetExport.notSavedIn'
                  : 'settings:sheetExport.notSavedHere',
              { folder: failure.folder },
            )}
          >
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              {t(read ? 'settings:sheetExport.readHint' : 'settings:sheetExport.pickHint')}
            </Text>
          </FileCard>
        </BottomSheet>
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
          titleIcon={<Icon name="checkCircle" size={TITLE_ICON} color={colors.success} />}
          closeAccessibilityLabel={t('settings:sheetExport.close')}
          onClose={close}
          card={false}
          errorText={note}
          confirm={buttons.length > 0 ? <Pair buttons={buttons} /> : undefined}
        >
          <FileCard name={saved.fileName}>
            <View style={styles.folderRow}>
              <View style={styles.iconSlot}>
                <Icon name="folder" size={FOLDER_ICON} color={colors.textSecondary} />
              </View>
              <View style={styles.fileText}>
                <Text style={[styles.folderText, { color: colors.textPrimary }]} numberOfLines={1}>
                  {saved.folder
                    ? t('settings:sheetExport.folder', { folder: saved.folder })
                    : t('settings:sheetExport.folderPicked')}
                </Text>
              </View>
              <Pressable
                onPress={save.isPending ? undefined : () => run(true)}
                accessibilityRole="button"
                accessibilityLabel={t('settings:sheetExport.changeFolder')}
                accessibilityState={{ busy: save.isPending }}
                hitSlop={CHANGE_SLOP}
                style={({ pressed }) => [
                  styles.change,
                  { borderColor: colors.borderStrong, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                {save.isPending ? (
                  <ActivityIndicator size="small" color={colors.textPrimary} />
                ) : (
                  <>
                    <Icon name="pen" size={14} color={colors.textPrimary} />
                    <Text style={[styles.changeText, { color: colors.textPrimary }]}>
                      {t('settings:sheetExport.change')}
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          </FileCard>
          {opens === false ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {t('settings:sheetExport.noOpener')}
            </Text>
          ) : null}
        </BottomSheet>
      );
    }

    return null;
  }
}

/** The sheets' two-button row height. */
const PAIR_HEIGHT = 48;
const TITLE_ICON = 22;
const FILE_ICON = 22;
const FOLDER_ICON = 20;
// "تغيير" draws 28 high; the slop makes its touch area 44 (owner, Dec 25: a small button).
const CHANGE_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** Share / Open (or Pick another folder / Back) on one line, the filled one first (owner). */
function Pair({
  buttons,
}: {
  buttons: { key: string; label: string; onPress: () => unknown; loading?: boolean }[];
}) {
  const styles = useStyles();
  return (
    <View style={styles.pair}>
      {buttons.map((b, i) => (
        <View key={b.key} style={styles.slot}>
          <Button
            label={b.label}
            variant={i === 0 ? 'primary' : 'outline'}
            height={PAIR_HEIGHT}
            loading={b.loading}
            onPress={() => void b.onPress()}
          />
        </View>
      ))}
    </View>
  );
}

/**
 * The file card (look 2 of export-sheets-3-looks.png, made smaller, name only, no square behind
 * the icon; Zaki, Dec 25): the spreadsheet icon and the file's name, then a line under a divider.
 * Saved: green icon. Failed: grey icon and a short red line under the name.
 */
function FileCard({
  name,
  problem,
  children,
}: {
  name: string;
  problem?: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Card style={styles.card}>
      <View style={styles.fileRow}>
        <View style={styles.iconSlot}>
          <Icon
            name="fileSheet"
            size={FILE_ICON}
            color={problem ? colors.textSecondary : colors.success}
          />
        </View>
        <View style={styles.fileText}>
          <Text
            style={[
              styles.fileName,
              { color: problem ? colors.textSecondary : colors.textPrimary },
            ]}
            numberOfLines={2}
            accessibilityLabel={name}
          >
            {displayFileName(name)}
          </Text>
          {problem ? (
            <Text style={[styles.problem, { color: colors.error }]}>{problem}</Text>
          ) : null}
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: colors.divider }]} />
      {children}
    </Card>
  );
}

const useStyles = createStyles((t) => ({
  pair: { flexDirection: 'row', gap: spacing.space3 },
  slot: { flex: 1 },
  card: { marginHorizontal: spacing.space4, paddingHorizontal: spacing.space3 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingVertical: spacing.space3 + 2,
  },
  // Both icons in one 24-wide column, so the file and the folder line up.
  iconSlot: { width: 24, alignItems: 'center' },
  fileText: { flex: 1, alignItems: 'flex-start' },
  fileName: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  problem: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    marginTop: 2,
  },
  divider: { height: StyleSheet.hairlineWidth },
  // Same space above and below "تغيير".
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingVertical: spacing.space2 + 2,
  },
  folderText: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    lineHeight: 20,
  },
  change: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 28,
    minWidth: 64,
    justifyContent: 'center',
    paddingHorizontal: spacing.space2 + 2,
    borderWidth: 1,
    borderRadius: 9,
  },
  changeText: {
    fontFamily: t.fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  hint: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    lineHeight: 20,
    paddingVertical: spacing.space3,
    alignSelf: 'flex-start',
  },
  note: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space3,
    alignSelf: 'flex-start',
  },
}));
