import { memo, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { CardSheet } from '@/components/CardSheet';
import { Icon } from '@/components/Icon';
import { IconWords } from '@/components/IconWords';
import { OptionList } from '@/components/OptionList';
import { createStyles, hairlineWidth, icon, spacing, useColors } from '@/theme/tokens';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';
import type { PersonDetail } from '@/services/sheetImport/personDetails';

import type { DuplicateMode, ImportItem, ItemState, ReviewGroup, ReviewSummary } from './plan';
import { TickMark } from './TickMark';

export type ReviewFilter = 'all' | 'PAID' | 'RECEIVED';

const LTR = (text: string) => `\u2066${text}\u2069`;

/** A group's name and count; the people already in Nuqta also say what happens to all of them. */
export function GroupHeading({
  group,
  count,
  mode,
  onMode,
}: {
  group: ReviewGroup;
  count: number;
  mode: DuplicateMode;
  onMode: (mode: DuplicateMode) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('settings');
  const [choosing, setChoosing] = useState(false);
  const title = t(`sheetImport.review.group.${group}`, { n: count });
  const labels = {
    add: t('sheetImport.review.existingAdd'),
    create: t('sheetImport.review.existingCreate'),
  };
  const choiceColor = mode === 'add' ? colors.success : colors.textPrimary;
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.caption, { color: colors.textSecondary }]}>
        {title}
      </Text>
      {group === 'existing' ? (
        <>
          <Pressable
            onPress={() => setChoosing(true)}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${labels[mode]}`}
            hitSlop={{ top: 14, bottom: 14, left: spacing.space3, right: spacing.space3 }}
            style={({ pressed }) => [styles.choice, pressed && styles.dim]}
          >
            <IconWords
              keepDeepTail
              end={
                <Icon name="chevronDown" size={icon.size - spacing.space2} color={choiceColor} />
              }
              style={[styles.caption, { color: choiceColor }]}
            >
              {labels[mode]}
            </IconWords>
          </Pressable>
          <CardSheet
            compact
            visible={choosing}
            title={t('sheetImport.review.existingTitle')}
            closeAccessibilityLabel={t('sheetImport.close')}
            onClose={() => setChoosing(false)}
          >
            <OptionList
              options={[
                {
                  value: 'add',
                  label: labels.add,
                  caption: t('sheetImport.review.existingAddHint'),
                },
                {
                  value: 'create',
                  label: labels.create,
                  caption: t('sheetImport.review.existingCreateHint'),
                },
              ]}
              selected={mode}
              onSelect={(next) => {
                onMode(next);
                setChoosing(false);
              }}
            />
          </CardSheet>
        </>
      ) : null}
    </View>
  );
}

/**
 * The button, and anything that failed (`children`). No words on what will be added: the rows and
 * the button say it (Zaki, Jan 2). Only a sheet whose own total differs from it is told.
 */
export function ReviewFooter({
  summary,
  bottomInset,
  children,
}: {
  summary: ReviewSummary;
  bottomInset: number;
  children: ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('settings');
  return (
    <View
      style={[
        styles.footer,
        { borderTopColor: colors.divider, paddingBottom: bottomInset + spacing.space6 },
      ]}
    >
      {summary.totals === 'mismatch' ? (
        <Text style={[styles.caption, { color: colors.warning }]}>
          {t('sheetImport.review.totalsMismatch')}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** The state as single values, so an unchanged row stays as it is when another one changes. */
interface ReviewRowProps extends ItemState {
  item: ImportItem;
  /** The occasion it will be under. */
  occasion?: string;
  /** The occasion its row names, when it can't be told which that is. */
  lostOccasion?: string;
  /** What the file says of this new person that they are added without. */
  dropped?: readonly PersonDetail[];
  onTick: (id: string, included: boolean) => void;
  onEdit: (id: string) => void;
}

/**
 * One review row: checkbox, name, type, date, amount and the pencil (Zaki's drawing 2, Dec 25). The
 * tick means "will be added": a row that can't be, whatever the user wants (an issue, or a name
 * several people have), has none and can't be ticked (Zaki, Dec 24). A transaction already in Nuqta
 * says so and starts without a tick; the user can tick it. A person with no amount reads "خالص" in
 * its place, or can't be ticked when their name is in Nuqta already (Zaki, Jan 2). Memoized: a tick
 * draws its row again, not every row on screen.
 */
export const ReviewRow = memo(function ReviewRow({
  item,
  occasion,
  lostOccasion,
  dropped,
  issue,
  sharedName,
  recorded,
  known,
  ticked,
  onTick,
  onEdit,
}: ReviewRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  // The occasion's name sits beside its icon, so it is brought down to the icon's middle.
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const blocked = issue !== null || sharedName || known;
  // A person with no amount, unless the name itself needs fixing.
  const settled = item.settled === true && issue === null;
  const name = item.name.trim() || t('settings:sheetImport.review.noName');
  const amount =
    item.amountMinor !== null
      ? formatAmount(item.amountMinor, language)
      : item.amountText.trim() || '-';
  const recordedText = t(
    recorded === 'amount'
      ? 'settings:sheetImport.review.recordedAmount'
      : 'settings:sheetImport.review.recorded',
  );
  const settledText = t(
    known ? 'settings:sheetImport.review.known' : 'settings:sheetImport.review.newSettled',
  );
  const typeColor = item.direction === 'PAID' ? colors.paid : colors.received;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onTick(item.id, !ticked)}
        disabled={blocked}
        accessibilityRole="checkbox"
        accessibilityLabel={[
          t('settings:sheetImport.review.include'),
          name,
          recorded ? recordedText : null,
          settled ? settledText : null,
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityState={{ checked: ticked, disabled: blocked }}
        hitSlop={spacing.space2}
      >
        <TickMark ticked={ticked} blocked={blocked} />
      </Pressable>

      <View style={styles.rowText}>
        <Text
          numberOfLines={1}
          style={[styles.strong, { color: colors.textPrimary }, !ticked && styles.dim]}
        >
          {name}
        </Text>
        <Text
          style={[
            styles.caption,
            { color: issue ? colors.error : settled ? colors.textSecondary : typeColor },
            !ticked && !issue && !known && styles.dim,
          ]}
        >
          {issue
            ? t(`settings:sheetImport.issues.${issue}`)
            : settled
              ? settledText
              : t(
                  item.direction === 'PAID'
                    ? 'transactions:direction.paid'
                    : 'transactions:direction.received',
                )}
          {item.dateProblem || item.settled ? null : (
            // The month by its name: "05/06" read the wrong way round shows here (audit #31).
            <Text style={{ color: colors.textSecondary }}>
              {` · ${formatCalendarDate(item.date, i18n.language)}`}
            </Text>
          )}
        </Text>
        {occasion !== undefined ? (
          <View style={[styles.occasion, !ticked && styles.dim]}>
            <IconWords
              icon={
                <Icon
                  name="calendar"
                  size={icon.size - spacing.space3}
                  color={colors.textSecondary}
                />
              }
              numberOfLines={1}
              style={[styles.caption, styles.occasionName, { color: colors.textSecondary }]}
            >
              {occasion}
            </IconWords>
          </View>
        ) : null}
        {lostOccasion !== undefined ? (
          <Text style={[styles.caption, { color: colors.warning }]}>
            {t('settings:sheetImport.occasions.unclear', { name: lostOccasion })}
          </Text>
        ) : null}
        {dropped?.map((detail) => (
          <Text key={detail} style={[styles.caption, { color: colors.warning }]}>
            {t(`settings:sheetImport.review.dropped.${detail}`)}
          </Text>
        ))}
        {sharedName || recorded ? (
          <Text style={[styles.caption, { color: colors.warning }]}>
            {sharedName ? t('settings:sheetImport.review.sharedName') : recordedText}
          </Text>
        ) : null}
      </View>

      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        style={[
          styles.amount,
          { color: issue ? colors.error : settled ? colors.textSecondary : colors.textPrimary },
          !ticked && styles.dim,
        ]}
      >
        {settled ? (known ? '' : t('common:balance.row.settled')) : LTR(amount)}
      </Text>

      <Pressable
        onPress={() => onEdit(item.id)}
        accessibilityRole="button"
        accessibilityLabel={`${t('settings:sheetImport.review.edit')}, ${name}`}
        hitSlop={spacing.space2}
        style={styles.pen}
      >
        <Icon name="pen" size={icon.size - spacing.space2} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
});

const useStyles = createStyles((t) => ({
  // The choice goes under the name when a large font leaves no room beside it.
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.space3,
    rowGap: spacing.space1,
    paddingTop: spacing.space4,
    paddingBottom: spacing.space2,
  },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  footer: {
    gap: spacing.space3,
    paddingHorizontal: spacing.space6,
    paddingTop: spacing.space3,
    borderTopWidth: hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  // Stretched text, start-aligned under the root direction (bug-007 / bug-035).
  rowText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  dim: { opacity: 0.45 },
  occasion: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  occasionName: { flexShrink: 1 },
  amount: {
    maxWidth: '35%',
    fontFamily: t.fontFamily,
    ...t.typography.bodyStrong,
    fontVariant: ['tabular-nums'],
    writingDirection: 'ltr',
  },
  pen: { padding: spacing.space1 },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'auto' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
}));
