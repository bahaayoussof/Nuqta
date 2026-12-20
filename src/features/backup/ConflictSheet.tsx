import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { HoldToConfirmButton } from '@/design-system/HoldToConfirmButton';
import {
  createStyles,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/design-system/tokens';
import { formatConflictTimestamp } from '@/lib/dates';

import {
  backupActionErrorKey,
  useBackupActions,
  useBackupState,
  useConflictSheet,
} from './useBackup';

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
 */
export function ConflictSheet() {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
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

  const handleClose = () => {
    if (!busy) setDismissed(true);
  };

  const handleConfirm = () => {
    if (busy || !selected) return;
    if (selected === 'merge') actions.merge.mutate();
    else if (selected === 'keepMine') actions.keepMine.mutate();
    else actions.restore.mutate();
  };

  const selectedBg = isDark ? '#1E293B' : '#EEF2F7';
  const selectedBorder = isDark ? '#64748B' : '#94A3B8';

  return (
    <BottomSheet
      visible={Boolean(conflict) && !dismissed}
      title={t('backup:conflict.title')}
      closeAccessibilityLabel={t('backup:conflict.later')}
      onClose={handleClose}
      errorText={errorKey ? t(errorKey) : null}
      confirm={
        <View style={[styles.footerContent, { direction }]}>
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
                    <Text style={[styles.optionTitle, { color: colors.textPrimary }]}>{label}</Text>
                    <Text style={[styles.optionHint, { color: colors.textSecondary }]}>{hint}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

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
    >
      <View style={[styles.infoCard, { direction }]}>
        <Text style={[styles.infoTitle, { color: colors.textPrimary }]}>
          {t('backup:conflict.cardTitle')}
        </Text>
        <Text style={[styles.infoTime, { color: colors.textSecondary }]}>
          {conflict ? formatConflictTimestamp(conflict.createdAt, i18n.language) : ''}
        </Text>
        <Text style={[styles.infoHint, { color: colors.textMuted }]}>
          {t('backup:conflict.cardHint')}
        </Text>
      </View>
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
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
  infoHint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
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
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3 + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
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
