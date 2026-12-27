import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { AppFlatList } from '@/components/AppFlatList';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { formatAmount } from '@/lib/money';
import {
  createStyles,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

import type { ImportOutcome, ImportResultRow } from './plan';

const OUTCOMES: readonly ImportOutcome[] = ['added', 'skipped', 'failed'];

/** Faded where the colour still reads at 4.5:1 on the card; the others are only just there. */
const FADED = 0.8;

/**
 * Above the table (Zaki's drawing, Dec 25): a card each for the rows added, skipped and failed.
 * Pressing one leaves its rows only in the table; pressing it again brings them all back.
 */
function SummaryCards({
  rows,
  selected,
  onSelect,
}: {
  rows: readonly ImportResultRow[];
  selected: ImportOutcome | null;
  onSelect: (outcome: ImportOutcome | null) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { t } = useTranslation('settings');
  const color = { added: colors.success, skipped: colors.warning, failed: colors.error };
  return (
    <View style={styles.cards}>
      {OUTCOMES.map((outcome) => {
        const n = rows.filter((row) => row.outcome === outcome).length;
        const form = outcome === 'added' && n === 1 ? 'addedSingle' : outcome;
        const isSelected = selected === outcome;
        return (
          <Card
            key={outcome}
            style={[styles.count, isSelected && { backgroundColor: colors.surfaceSubtle }]}
          >
            <Pressable
              onPress={() => onSelect(isSelected ? null : outcome)}
              disabled={n === 0}
              accessibilityRole="button"
              accessibilityLabel={t(`sheetImport.done.count.${form}`, { n })}
              accessibilityState={{ selected: isSelected, disabled: n === 0 }}
              style={styles.countInner}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
                style={[
                  styles.countLabel,
                  { color: color[outcome] },
                  isDark && outcome !== 'failed' && { opacity: FADED },
                ]}
              >
                {t(`sheetImport.done.status.${outcome}`)}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={[styles.countNumber, { color: colors.textPrimary }]}
              >
                {String(n)}
              </Text>
            </Pressable>
          </Card>
        );
      })}
    </View>
  );
}

/**
 * The import's result (Zaki's design, Dec 24): the counts, one card with a row per item, what happened to it in
 * words and colour, and the two buttons under it. Only the rows on screen are drawn, and they scroll
 * inside the card, so its column names and the buttons stay in reach with hundreds of rows.
 */
export function SummaryStep({
  rows,
  notes = [],
  bottomInset,
  onFinish,
  onAgain,
}: {
  rows: readonly ImportResultRow[];
  /** What happened to the file's occasions, a line each. */
  notes?: readonly string[];
  bottomInset: number;
  onFinish: () => void;
  onAgain: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('settings');
  const [only, setOnly] = useState<ImportOutcome | null>(null);
  const shown = useMemo(
    () => (only ? rows.filter((row) => row.outcome === only) : rows),
    [rows, only],
  );
  const heading = [styles.heading, { color: colors.textMuted }];
  return (
    <View style={styles.screen}>
      <View style={styles.body}>
        <SummaryCards rows={rows} selected={only} onSelect={setOnly} />
        {notes.length > 0 ? (
          <View style={styles.notes}>
            {notes.map((note) => (
              <Text key={note} style={[styles.note, { color: colors.textSecondary }]}>
                {note}
              </Text>
            ))}
          </View>
        ) : null}
        <Card style={styles.card}>
          <View style={[styles.header, { backgroundColor: colors.surfaceSubtle }]}>
            <View style={styles.name}>
              <Text style={heading}>{t('sheetImport.done.column.name')}</Text>
            </View>
            <View style={styles.amount}>
              <Text style={heading}>{t('sheetImport.done.column.amount')}</Text>
            </View>
            <View style={styles.status}>
              <Text style={heading}>{t('sheetImport.done.column.status')}</Text>
            </View>
          </View>
          <AppFlatList
            // Another choice starts at its own top.
            key={only ?? 'all'}
            data={shown}
            keyExtractor={(row) => row.id}
            renderItem={({ item, index }) => <SummaryRow row={item} first={index === 0} />}
            initialNumToRender={14}
            windowSize={7}
          />
        </Card>
      </View>
      <View style={[styles.buttons, { paddingBottom: bottomInset + spacing.space6 }]}>
        <View style={styles.finish}>
          <Button
            label={t('sheetImport.done.finish')}
            height={BUTTON_HEIGHT}
            borderRadius={radius.lg}
            onPress={onFinish}
          />
        </View>
        <View style={styles.again}>
          <Button
            label={t('sheetImport.done.again')}
            variant="outline"
            height={BUTTON_HEIGHT}
            borderRadius={radius.lg}
            onPress={onAgain}
          />
        </View>
      </View>
    </View>
  );
}

function SummaryRow({ row, first }: { row: ImportResultRow; first: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation('settings');
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const skipped = row.outcome === 'skipped';
  const name = row.name.trim() || t('sheetImport.review.noName');
  // An amount that could not be read shows as the sheet has it, without a currency of ours.
  const known = row.amountMinor !== null;
  const amount =
    row.amountMinor !== null
      ? formatAmount(row.amountMinor, language)
      : row.amountText.trim() || '-';
  const currency = t('transactions:form.currency');
  const status = t(`sheetImport.done.status.${row.outcome}`);
  const statusColor = {
    added: colors.success,
    skipped: colors.textMuted,
    failed: colors.error,
  }[row.outcome];
  const text = { color: skipped ? colors.textMuted : colors.textPrimary };

  return (
    <View
      accessible
      accessibilityLabel={`${name}, ${known ? `${amount} ${currency}` : amount}, ${status}`}
      style={[
        styles.row,
        !first && { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
      ]}
    >
      <View style={styles.name}>
        <Text numberOfLines={2} style={[styles.strong, text, skipped && styles.struck]}>
          {name}
        </Text>
      </View>
      <View style={styles.amount}>
        {/* One text, so the currency shares the number's baseline; a big amount shrinks to fit. */}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          style={[styles.strong, styles.number, text, skipped && styles.struck]}
        >
          {`\u2066${amount}\u2069`}
          {known ? (
            <Text style={[styles.currency, { color: colors.textMuted }]}>{` ${currency}`}</Text>
          ) : null}
        </Text>
      </View>
      <View style={styles.status}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          style={[styles.statusText, { color: statusColor }]}
        >
          {status}
        </Text>
      </View>
    </View>
  );
}

const BUTTON_HEIGHT = 54;

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  // The card is as tall as its rows, up to the space above the buttons; then the rows scroll.
  body: { flex: 1, padding: spacing.space4, gap: spacing.space4 },
  card: { flexShrink: 1, borderRadius: 18 },
  notes: { alignItems: 'flex-start' },
  note: { fontFamily: t.fontFamily, ...t.typography.secondary },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingHorizontal: spacing.space4,
    paddingVertical: 15,
  },
  // Aligned through the layout direction, never `textAlign` (bug-035): mirrored in English.
  name: { flex: 1, alignItems: 'flex-start' },
  amount: { width: 88, alignItems: 'center' },
  status: { width: 74, alignItems: 'flex-end' },
  heading: { fontFamily: t.fontFamily, fontSize: 11, lineHeight: 16, fontWeight: '500' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  number: { fontVariant: ['tabular-nums'] },
  currency: { fontFamily: t.fontFamily, fontSize: 10, fontWeight: '400' },
  struck: { textDecorationLine: 'line-through' },
  statusText: {
    fontFamily: t.fontFamily,
    ...t.typography.secondary,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  cards: { flexDirection: 'row', gap: spacing.space2 },
  count: { flex: 1 },
  countInner: {
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space2,
    gap: 2,
  },
  // The word at the start, its number under it at the end: mirrored in English.
  countLabel: { alignSelf: 'flex-start', fontFamily: t.fontFamily, ...t.typography.caption },
  countNumber: {
    alignSelf: 'flex-end',
    fontFamily: t.fontFamily,
    ...t.typography.headline,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space3,
  },
  // 1.08: wider, and "استيراد ملف تاني" still fits on one line on a 360dp phone.
  // `row` stretches each button to the taller one, when a label wraps at a large font size.
  finish: { flex: 1.08, flexDirection: 'row' },
  again: { flex: 1, flexDirection: 'row' },
}));
