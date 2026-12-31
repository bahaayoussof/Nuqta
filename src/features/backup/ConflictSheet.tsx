import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, type ScrollViewInstance } from 'react-native';

import { AppScrollView } from '@/components/AppScrollView';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HoldToConfirmButton } from '@/components/HoldToConfirmButton';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';
import { formatConflictTimestamp } from '@/lib/dates';

import {
  backupActionErrorKey,
  useBackupActions,
  useBackupState,
  useConflictSheet,
} from './useBackup';
import { backupCountsList } from './foundBackup';

export type ConflictChoice = 'merge' | 'keepMine' | 'restore';

const OPTIONS: readonly {
  value: ConflictChoice;
  titleKey: string;
  hintKey: string;
}[] = [
  { value: 'merge', titleKey: 'backup:conflict.merge', hintKey: 'backup:conflict.mergeHint' },
  {
    value: 'keepMine',
    titleKey: 'backup:conflict.keepMine',
    hintKey: 'backup:conflict.keepMineHint',
  },
  {
    value: 'restore',
    titleKey: 'backup:conflict.restore',
    hintKey: 'backup:conflict.restoreHint',
  },
];

const BUTTON_HEIGHT = 48;
const RADIO_SIZE = 22;
const RADIO_DOT_SIZE = 7;

/**
 * The one warning when Drive's newest copy came from another device and was never seen here:
 * merge both (default), keep this device's copy, or restore Drive's copy. Shown over any screen.
 * It says what Drive's copy holds, and in red what keeping this device's copy loses.
 */
export function ConflictSheet() {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useColors();
  const { data: state } = useBackupState();
  const actions = useBackupActions();
  const dismissed = useConflictSheet((s) => s.dismissed);
  const setDismissed = useConflictSheet((s) => s.setDismissed);
  const [selected, setSelected] = useState<ConflictChoice>('merge');

  const conflict = state?.conflict ?? null;
  const busy = actions.merge.isPending || actions.restore.isPending || actions.keepMine.isPending;
  const failed = actions.merge.error ?? actions.restore.error ?? actions.keepMine.error;
  const errorKey = busy ? null : backupActionErrorKey(failed);
  const direction = i18n.dir(i18n.language);
  const scroller = useRef<ScrollViewInstance>(null);
  const counts = conflict ? backupCountsList(t, conflict) : '';

  const handleClose = () => {
    if (!busy) setDismissed(true);
  };

  const handleConfirm = () => {
    if (busy || !selected) return;
    if (selected === 'merge') actions.merge.mutate();
    else if (selected === 'keepMine') actions.keepMine.mutate();
    else actions.restore.mutate();
  };

  // The theme's own tones, so the selected row follows light and dark like the rest of the sheet.
  const selectedBg = colors.sheetCardSubtle;
  const selectedBorder = colors.borderStrong;

  return (
    <BottomSheet
      visible={Boolean(conflict) && !dismissed}
      title={t('backup:conflict.title')}
      closeAccessibilityLabel={t('backup:conflict.later')}
      onClose={handleClose}
      errorText={errorKey ? t(errorKey) : null}
      confirm={
        <View style={[styles.footerContent, { direction }]}>
          <View style={[styles.actionsRow, { direction }]}>
            <View style={styles.confirmSlot}>
              <HoldToConfirmButton
                label={t('backup:conflict.confirm')}
                accessibilityHint={t('backup:conflict.a11yHint')}
                tone="primary"
                height={BUTTON_HEIGHT}
                loading={busy}
                disabled={!selected}
                onConfirm={handleConfirm}
              />
            </View>
            <View style={styles.laterSlot}>
              <Button
                label={t('backup:conflict.later')}
                variant="neutral"
                height={BUTTON_HEIGHT}
                onPress={handleClose}
                disabled={busy}
              />
            </View>
          </View>

          <Text style={[styles.holdHint, { color: colors.textMuted }]}>
            {t('backup:conflict.holdHint')}
          </Text>
        </View>
      }
      card={false}
      scrolls={false}
    >
      <AppScrollView
        ref={scroller}
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        // The red warning opens below the fold on a short screen: bring it up.
        onContentSizeChange={() => {
          if (selected === 'keepMine') scroller.current?.scrollToEnd();
        }}
      >
        <View style={[styles.scrollContent, { direction }]}>
          <Card style={styles.infoCard}>
            <Text style={[styles.infoTitle, { color: colors.textPrimary }]}>
              {t('backup:conflict.cardTitle')}
            </Text>
            <Text style={[styles.infoTime, { color: colors.textSecondary }]}>
              {conflict ? formatConflictTimestamp(conflict.createdAt, i18n.language) : ''}
            </Text>
            {counts ? (
              <Text style={[styles.infoCounts, { color: colors.textPrimary }]}>
                {t('backup:conflict.holds', { list: counts })}
              </Text>
            ) : null}
          </Card>

          <View accessibilityRole="radiogroup" style={styles.optionsList}>
            {OPTIONS.map((option) => {
              const isSelected = selected === option.value;
              const label = t(option.titleKey);
              const hint = t(option.hintKey);
              return (
                <Pressable
                  key={option.value}
                  testID={`conflict-option-${option.value}`}
                  onPress={() => setSelected(option.value)}
                  disabled={busy}
                  accessibilityRole="radio"
                  accessibilityLabel={`${label}, ${hint}`}
                  accessibilityState={{ selected: isSelected, checked: isSelected, disabled: busy }}
                  style={({ pressed }) => [
                    styles.optionRow,
                    {
                      backgroundColor: isSelected ? selectedBg : colors.sheetCard,
                      borderColor: isSelected ? selectedBorder : colors.borderDefault,
                    },
                    pressed && !busy && { opacity: 0.88 },
                  ]}
                >
                  <View style={styles.optionHead}>
                    <View
                      style={[
                        styles.radioOuter,
                        isSelected
                          ? { backgroundColor: colors.primary, borderColor: colors.primary }
                          : { backgroundColor: 'transparent', borderColor: colors.borderStrong },
                      ]}
                    >
                      {isSelected ? (
                        <View style={[styles.radioDot, { backgroundColor: colors.primaryText }]} />
                      ) : null}
                    </View>
                    <View style={styles.optionText}>
                      <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>
                        {label}
                      </Text>
                      <Text style={[styles.optionHint, { color: colors.textSecondary }]}>
                        {hint}
                      </Text>
                    </View>
                  </View>
                  {isSelected && option.value === 'keepMine' ? (
                    <View style={[styles.loss, { backgroundColor: colors.destructiveSurface }]}>
                      <Text style={[styles.lossTitle, { color: colors.destructive }]}>
                        {t('backup:conflict.lossTitle')}
                      </Text>
                      <Text style={[styles.lossBody, { color: colors.destructive }]}>
                        {counts
                          ? t('backup:conflict.lossBody', { list: counts })
                          : t('backup:conflict.lossBodyPlain')}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </AppScrollView>
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: spacing.space5,
    paddingHorizontal: spacing.space4,
  },
  infoCard: {
    padding: spacing.space4,
    gap: spacing.space1,
    alignItems: 'flex-start',
  },
  infoTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  infoTime: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  infoCounts: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: '700',
    lineHeight: t.typography.secondary.lineHeight,
    marginTop: spacing.space1,
  },
  footerContent: {
    gap: spacing.space3,
  },
  optionsList: {
    gap: spacing.space2 + 2,
  },
  optionRow: {
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3 + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  optionHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space3,
  },
  radioOuter: {
    width: RADIO_SIZE,
    height: RADIO_SIZE,
    borderRadius: radius.full,
    borderWidth: 1.5,
    marginTop: 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: RADIO_DOT_SIZE,
    height: RADIO_DOT_SIZE,
    borderRadius: radius.full,
  },
  optionText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 2,
  },
  optionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  optionHint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  loss: {
    alignItems: 'flex-start',
    gap: spacing.space1,
    padding: spacing.space3,
    borderRadius: radius.md,
  },
  lossTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: '700',
    lineHeight: t.typography.secondary.lineHeight,
  },
  lossBody: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.space3,
    marginTop: spacing.space1,
  },
  confirmSlot: {
    flex: 1.55,
  },
  laterSlot: {
    flex: 1,
  },
  holdHint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
}));
