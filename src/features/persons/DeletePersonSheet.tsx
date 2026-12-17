import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/design-system/BottomSheet';
import { GroupRows } from '@/design-system/FormGroup';
import { createStyles, spacing, useColors } from '@/design-system/tokens';

/** Keeps a Latin name from reordering the Arabic text around it (Unicode FSI … PDI). */
const isolate = (text: string) => `⁨${text}⁩`;

/**
 * Arabic count form for `delete.withTransactions.<form>`: 1 → واحدة, 2 → dual, 3–10 → plural,
 * 11+ → singular. Chosen by hand: i18next plurals (a `count` variable) are avoided (cerebrum).
 */
export function countForm(n: number): 'one' | 'two' | 'few' | 'many' {
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  return n <= 10 ? 'few' : 'many';
}

export interface DeletePersonSheetProps {
  name: string;
  /** The person's transactions; with none there is no choice to make, only a plain delete. */
  count: number;
  deleting: boolean;
  errorText?: string | null;
  onCancel: () => void;
  onDelete: (keepTransactions: boolean) => void;
}

/**
 * Person Details delete confirmation: a bottom sheet with a choice (delete the transactions too,
 * or the person only), one filled red «حذف» confirm, and a plain cancel.
 * Mount it only while open, so the choice starts at the first row each time.
 */
export function DeletePersonSheet({
  name,
  count,
  deleting,
  errorText,
  onCancel,
  onDelete,
}: DeletePersonSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('persons');
  const [keepTransactions, setKeepTransactions] = useState(false);
  // `n`, not `count`: i18next would treat `count` as a plural (cerebrum).
  const vars = { name: isolate(name), n: count };

  const options = [
    {
      keep: false,
      label: t(`delete.withTransactions.${countForm(count)}`, vars),
      hint: t('delete.withTransactionsHint'),
    },
    { keep: true, label: t('delete.personOnly', vars), hint: t('delete.personOnlyHint') },
  ];

  return (
    <BottomSheet
      visible
      title={t('delete.title', vars)}
      subtitle={t('delete.body')}
      closeAccessibilityLabel={t('delete.cancel')}
      onClose={onCancel}
      primaryAction={{
        label: t('delete.confirm'),
        tone: 'destructive',
        onPress: () => onDelete(count > 0 && keepTransactions),
        loading: deleting,
      }}
      cancelLabel={t('delete.cancel')}
      cancelDisabled={deleting}
      errorText={errorText}
    >
      {count > 0 ? (
        <View accessibilityRole="radiogroup">
          <GroupRows>
            {options.map((option) => {
              const selected = option.keep === keepTransactions;
              return (
                <Pressable
                  key={String(option.keep)}
                  onPress={() => setKeepTransactions(option.keep)}
                  disabled={deleting}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: deleting }}
                  style={[
                    styles.option,
                    // Hex alpha on the 6-digit primary token: 14 = 8%.
                    selected && { backgroundColor: `${colors.primary}14` },
                  ]}
                >
                  {selected ? (
                    <View style={[styles.accent, { backgroundColor: colors.primary }]} />
                  ) : null}
                  <View
                    style={[
                      styles.radio,
                      { borderColor: selected ? colors.primary : colors.borderStrong },
                    ]}
                  >
                    {selected ? (
                      <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />
                    ) : null}
                  </View>
                  <View style={styles.optionText}>
                    <Text style={[styles.optionLabel, { color: colors.textPrimary }]}>
                      {option.label}
                    </Text>
                    <Text style={[styles.optionHint, { color: colors.textSecondary }]}>
                      {option.hint}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </GroupRows>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const RADIO = 20;

const useStyles = createStyles((t) => ({
  // Square rows of the sheet card (it clips the corners), divided by `GroupRows`.
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
  },
  // The selected row's bar on its start edge (right in Arabic), full row height.
  accent: {
    position: 'absolute',
    start: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  radio: {
    width: RADIO,
    height: RADIO,
    borderRadius: RADIO / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: RADIO / 2,
    height: RADIO / 2,
    borderRadius: RADIO / 4,
  },
  optionText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1 / 2,
  },
  optionLabel: {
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
}));
