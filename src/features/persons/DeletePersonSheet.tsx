import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { BottomSheet } from '@/design-system/BottomSheet';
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
  /** The person's transactions: they are always deleted with the person. */
  count: number;
  deleting: boolean;
  errorText?: string | null;
  onCancel: () => void;
  onDelete: () => void;
}

/**
 * Person Details delete confirmation: a bottom sheet with one filled red «حذف» and a plain
 * cancel. With transactions, a card says what goes ("Delete Ali and 2 transactions", removed for
 * good). There is no choice: a person is never deleted without their transactions.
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
  // `n`, not `count`: i18next would treat `count` as a plural (cerebrum).
  const vars = { name: isolate(name), n: count };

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
        onPress: onDelete,
        loading: deleting,
      }}
      cancelLabel={t('delete.cancel')}
      cancelDisabled={deleting}
      errorText={errorText}
    >
      {count > 0 ? (
        <View style={styles.card}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>
            {t(`delete.withTransactions.${countForm(count)}`, vars)}
          </Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            {t('delete.withTransactionsHint')}
          </Text>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  // The sheet's card (it clips the corners) holds this one info row.
  card: {
    alignItems: 'flex-start',
    gap: spacing.space1 / 2,
    padding: spacing.space4,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  hint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));
