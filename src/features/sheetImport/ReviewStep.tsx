import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { FilterChips } from '@/components/FilterChips';
import { FormGroup } from '@/components/FormGroup';
import { Icon } from '@/components/Icon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SettingsRow } from '@/components/SettingsRow';
import { createStyles, icon, spacing, useColors } from '@/theme/tokens';
import { countForm } from '@/lib/countForm';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';

import {
  type DuplicateMode,
  type ImportItem,
  itemIssue,
  type leftOutByName,
  type ReviewSummary,
} from './plan';

export type ReviewFilter = 'all' | 'PAID' | 'RECEIVED';

const LTR = (text: string) => `⁦${text}⁩`;

interface ReviewHeaderProps {
  summary: ReviewSummary;
  filter: ReviewFilter;
  onFilter: (filter: ReviewFilter) => void;
  duplicateMode: DuplicateMode;
  onDuplicateMode: (mode: DuplicateMode) => void;
  onColumns: () => void;
}

/**
 * Step 3's top (owner spec, figure 6): the totals line (what will be added, and whether it agrees
 * with the sheet's totals row), the way back to the columns, the existing-names choice (skip by
 * default, add to them, or new people) and the type filter.
 */
export function ReviewHeader({
  summary,
  filter,
  onFilter,
  duplicateMode,
  onDuplicateMode,
  onColumns,
}: ReviewHeaderProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const money = (minor: bigint) =>
    LTR(`${formatAmount(minor, language)} ${t('transactions:form.currency')}`);

  return (
    <View style={styles.body}>
      <View style={styles.totals}>
        <Text
          style={[styles.strong, { color: colors.textPrimary }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {t('settings:sheetImport.review.total', {
            paid: money(summary.paidMinor),
            received: money(summary.receivedMinor),
          })}
        </Text>
        {summary.totals !== 'none' ? (
          <Text
            style={[
              styles.caption,
              { color: summary.totals === 'match' ? colors.success : colors.warning },
            ]}
          >
            {t(
              summary.totals === 'match'
                ? 'settings:sheetImport.review.totalsMatch'
                : 'settings:sheetImport.review.totalsMismatch',
            )}
          </Text>
        ) : null}
        {summary.flagged > 0 ? (
          <Text style={[styles.caption, { color: colors.error }]}>
            {t('settings:sheetImport.review.flagged', { n: summary.flagged })}
          </Text>
        ) : null}
      </View>

      <FormGroup>
        <SettingsRow
          icon="filter"
          label={t('settings:sheetImport.review.columns')}
          value={t('settings:sheetImport.review.columnsValue')}
          onPress={onColumns}
        />
      </FormGroup>

      {summary.existingNames > 0 ? (
        <View style={styles.existing}>
          <Text style={[styles.text, { color: colors.textSecondary }]}>
            {t('settings:sheetImport.review.existing', {
              names: summary.existingNames,
              rows: t(`settings:sheetImport.pick.rows.${countForm(summary.existingItems)}`, {
                n: summary.existingItems,
              }),
            })}
          </Text>
          <SegmentedControl
            options={[
              { value: 'skip', label: t('settings:sheetImport.review.skipExisting') },
              { value: 'add', label: t('settings:sheetImport.review.addExisting') },
              { value: 'create', label: t('settings:sheetImport.review.createExisting') },
            ]}
            selected={duplicateMode}
            onSelect={onDuplicateMode}
          />
        </View>
      ) : null}

      <FilterChips
        options={[
          { value: 'all', label: t('settings:sheetImport.review.all', { n: summary.counts.all }) },
          {
            value: 'PAID',
            label: t('settings:sheetImport.review.paid', { n: summary.counts.PAID }),
          },
          {
            value: 'RECEIVED',
            label: t('settings:sheetImport.review.received', { n: summary.counts.RECEIVED }),
          },
        ]}
        selected={filter}
        onSelect={onFilter}
      />
    </View>
  );
}

interface ReviewRowProps {
  item: ImportItem;
  /** Why its name keeps it out (`leftOutByName`), else null. */
  willSkip: ReturnType<typeof leftOutByName>;
  onToggle: () => void;
  onEdit: () => void;
}

/**
 * One review row: checkbox, name, type, amount and the pencil (figure 6). The tick means "will be
 * added", so a row that stays out whatever its checkbox says (an issue, or its name) has none and
 * can't be ticked (Zaki, Dec 24). The user's own choice is kept in `included` and shows again once
 * the reason is gone.
 */
export function ReviewRow({ item, willSkip, onToggle, onEdit }: ReviewRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const issue = itemIssue(item);
  const blocked = issue !== null || willSkip !== null;
  const ticked = item.included && !blocked;
  const typeColor = item.direction === 'PAID' ? colors.paid : colors.received;
  const name = item.name.trim() || t('settings:sheetImport.review.noName');
  const amount =
    item.amountMinor !== null
      ? formatAmount(item.amountMinor, language)
      : item.amountText.trim() || '-';

  return (
    <View style={styles.row}>
      <Pressable
        onPress={onToggle}
        disabled={blocked}
        accessibilityRole="checkbox"
        accessibilityLabel={`${t('settings:sheetImport.review.include')}, ${name}`}
        accessibilityState={{ checked: ticked, disabled: blocked }}
        hitSlop={spacing.space2}
        style={[
          styles.check,
          {
            borderColor: ticked ? colors.primary : colors.borderStrong,
            backgroundColor: ticked ? colors.primary : undefined,
            opacity: blocked ? 0.4 : 1,
          },
        ]}
      >
        {ticked ? (
          <Icon name="check" size={icon.size - spacing.space3} color={colors.primaryText} />
        ) : null}
      </Pressable>

      <View style={[styles.rowText, !ticked && styles.dim]}>
        <Text
          numberOfLines={1}
          style={[styles.strong, { color: colors.textPrimary }, !item.included && styles.struck]}
        >
          {name}
        </Text>
        <Text style={[styles.caption, { color: issue ? colors.error : typeColor }]}>
          {issue
            ? t(`settings:sheetImport.issues.${issue}`)
            : willSkip
              ? t(
                  willSkip === 'exists'
                    ? 'settings:sheetImport.review.willSkip'
                    : 'settings:sheetImport.review.sharedName',
                )
              : t(
                  item.direction === 'PAID'
                    ? 'transactions:direction.paid'
                    : 'transactions:direction.received',
                )}
          {item.dateProblem ? null : (
            // The month by its name: "05/06" read the wrong way round shows here (audit #31).
            <Text style={{ color: colors.textSecondary }}>
              {` · ${formatCalendarDate(item.date, i18n.language)}`}
            </Text>
          )}
        </Text>
      </View>

      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        style={[
          styles.amount,
          { color: issue ? colors.error : colors.textPrimary },
          !ticked && styles.dim,
        ]}
      >
        {LTR(amount)}
      </Text>

      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`${t('settings:sheetImport.review.edit')}, ${name}`}
        hitSlop={spacing.space2}
        style={styles.pen}
      >
        <Icon name="pen" size={icon.size - spacing.space2} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  // The list it heads brings the side margin.
  body: { paddingVertical: spacing.space4, gap: spacing.space4 },
  totals: { gap: spacing.space1, alignItems: 'flex-start' },
  existing: { gap: spacing.space2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Stretched text, start-aligned under the root direction (bug-007 / bug-035).
  rowText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  dim: { opacity: 0.45 },
  struck: { textDecorationLine: 'line-through' },
  amount: {
    maxWidth: '35%',
    fontFamily: t.fontFamily,
    ...t.typography.bodyStrong,
    fontVariant: ['tabular-nums'],
    writingDirection: 'ltr',
  },
  pen: { padding: spacing.space1 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'auto' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
}));
