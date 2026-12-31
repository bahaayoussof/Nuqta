import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { AppFlatList } from '@/components/AppFlatList';
import { BottomSheet } from '@/components/BottomSheet';
import { GroupedRow } from '@/components/GroupedRow';
import { Icon } from '@/components/Icon';
import { IconWords } from '@/components/IconWords';
import { OccasionCaption } from '@/components/OccasionCaption';
import { countForm } from '@/lib/countForm';
import { formatCalendarDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';
import { createStyles, hairlineWidth, icon, radius, spacing, useColors } from '@/theme/tokens';

import { OccasionChoiceSheet } from './OccasionChoiceSheet';
import {
  choiceFor,
  newName,
  NO_OCCASION,
  type OccasionChoice,
  type OccasionChoices,
  type OccasionEntry,
  type OccasionIndex,
  occasionOf,
} from './occasions';
import { type ImportItem, itemState, type ReviewContext } from './plan';

const LTR = (text: string) => `\u2066${text}\u2069`;

type Line =
  | {
      kind: 'head';
      key: string;
      entry: OccasionEntry | null;
      choice: OccasionChoice;
      open: boolean;
      count: number;
      totalMinor: bigint;
      last: boolean;
    }
  | {
      kind: 'row';
      key: string;
      item: ImportItem;
      recorded: boolean;
      lostOccasion: string | undefined;
      first: boolean;
      last: boolean;
    };

/**
 * After the columns, when the file has Nuqta's Occasions tab (Zaki, Dec 27): which occasions to
 * bring, each opening on its transactions, and the ones with no occasion as one more. An occasion
 * already in Nuqta says so, with the choice to add into it or make another beside it.
 */
export function ChooseOccasionsSheet({
  visible,
  index,
  items,
  context,
  choices,
  onChoices,
  onClose,
  onContinue,
}: {
  visible: boolean;
  index: OccasionIndex;
  items: readonly ImportItem[];
  context: ReviewContext;
  choices: OccasionChoices;
  onChoices: (choices: OccasionChoices) => void;
  onClose: () => void;
  onContinue: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation(['settings', 'transactions']);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);

  const byOccasion = useMemo(() => {
    const map = new Map<string, ImportItem[]>();
    for (const item of items) {
      const key = occasionOf(index, item);
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return map;
  }, [index, items]);

  // Every occasion of the file, then the transactions that have none.
  const keys = useMemo(
    () => [
      ...index.entries.map((e) => e.key),
      ...(byOccasion.has(NO_OCCASION) ? [NO_OCCASION] : []),
    ],
    [index, byOccasion],
  );
  const entries = useMemo(() => new Map(index.entries.map((e) => [e.key, e])), [index]);
  const ticked = keys.filter((key) => choiceFor(choices, key).ticked);
  const all = ticked.length === keys.length;

  const change = (key: string, patch: Partial<OccasionChoice>) =>
    onChoices(new Map(choices).set(key, { ...choiceFor(choices, key), ...patch }));
  const tickAll = () =>
    onChoices(
      new Map(keys.map((key) => [key, { ...choiceFor(choices, key), ticked: !all }] as const)),
    );
  const toggleOpen = (key: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const lines = keys.flatMap((key): Line[] => {
    const own = byOccasion.get(key) ?? [];
    const choice = choiceFor(choices, key);
    const shown = open.has(key) && own.length > 0;
    const head: Line = {
      kind: 'head',
      key,
      entry: entries.get(key) ?? null,
      choice,
      open: shown,
      count: own.length,
      totalMinor: own.reduce((n, i) => n + BigInt(i.amountMinor ?? 0), 0n),
      last: !shown,
    };
    if (!shown) return [head];
    // Another occasion holds nothing yet; its people can still have the transaction recorded.
    return [
      head,
      ...own.map((item, i): Line => ({
        kind: 'row',
        key: `${key}/${item.id}`,
        item,
        recorded: itemState(item, context).recorded !== null,
        lostOccasion: index.unmatched.get(item.line),
        first: i === 0,
        last: i === own.length - 1,
      })),
    ];
  });

  const editingEntry = editing === null ? null : (entries.get(editing) ?? null);
  const count = index.entries.length;

  return (
    <>
      <BottomSheet
        visible={visible}
        title={t('sheetImport.occasions.title')}
        closeAccessibilityLabel={t('sheetImport.close')}
        onClose={onClose}
        card={false}
        fill="content"
        above={
          <View style={styles.above}>
            <Text style={[styles.caption, { color: colors.textSecondary }]}>
              {t(`sheetImport.occasions.inFile.${countForm(count)}`, { n: count })}
            </Text>
            <Pressable onPress={tickAll} accessibilityRole="button" hitSlop={spacing.space3}>
              <Text style={[styles.action, { color: colors.textPrimary }]}>
                {t(all ? 'sheetImport.occasions.clearAll' : 'sheetImport.occasions.selectAll')}
              </Text>
            </Pressable>
          </View>
        }
        primaryAction={{
          label: t('sheetImport.columns.next'),
          onPress: onContinue,
          disabled: ticked.length === 0,
        }}
      >
        <AppFlatList
          style={styles.list}
          contentContainerStyle={styles.content}
          data={lines}
          keyExtractor={(line) => line.key}
          initialNumToRender={14}
          windowSize={7}
          renderItem={({ item: line }) =>
            line.kind === 'head' ? (
              <View style={line.last && styles.group}>
                <GroupedRow first last={line.last}>
                  <Head
                    entry={line.entry}
                    choice={line.choice}
                    open={line.open}
                    count={line.count}
                    totalMinor={line.totalMinor}
                    onTick={() => change(line.key, { ticked: !line.choice.ticked })}
                    onOpen={() => toggleOpen(line.key)}
                    onChoose={() => setEditing(line.key)}
                  />
                </GroupedRow>
              </View>
            ) : (
              // Zaki, Dec 28: the open occasion is one card, its transactions in a box inside it.
              // Each is still its own cell of the list, so the box is drawn a slice at a time.
              <View style={line.last && styles.group}>
                <GroupedRow first={false} last={line.last} divider={false}>
                  <View style={[styles.inset, line.last && styles.insetEnd]}>
                    <View
                      style={[
                        { backgroundColor: colors.sheetSurface },
                        line.first && styles.boxTop,
                        line.last && styles.boxBottom,
                      ]}
                    >
                      {line.first ? null : (
                        <View
                          style={[styles.separator, { backgroundColor: colors.borderDefault }]}
                        />
                      )}
                      <Row
                        item={line.item}
                        recorded={line.recorded}
                        lostOccasion={line.lostOccasion}
                      />
                    </View>
                  </View>
                </GroupedRow>
              </View>
            )
          }
        />
      </BottomSheet>
      <OccasionChoiceSheet
        entry={visible ? editingEntry : null}
        choice={choiceFor(choices, editing ?? NO_OCCASION)}
        onClose={() => setEditing(null)}
        onDone={(patch) => {
          if (editing !== null) change(editing, patch);
          setEditing(null);
        }}
      />
    </>
  );
}

function Head({
  entry,
  choice,
  open,
  count,
  totalMinor,
  onTick,
  onOpen,
  onChoose,
}: Pick<Extract<Line, { kind: 'head' }>, 'entry' | 'choice' | 'open' | 'count' | 'totalMinor'> & {
  onTick: () => void;
  onOpen: () => void;
  onChoose: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation(['settings', 'occasions']);
  const createNew = entry !== null && entry.existingId !== null && choice.createNew;
  const title =
    entry === null
      ? t('sheetImport.occasions.none')
      : createNew
        ? newName(entry, choice)
        : entry.occasion.title;
  const countLabel =
    count > 0
      ? t(`occasions:row.transactions.${countForm(count)}`, { n: count })
      : t('sheetImport.occasions.noTransactions');
  const titleColor = choice.ticked ? colors.textPrimary : colors.textSecondary;

  return (
    <View style={styles.head}>
      <View style={styles.headRow}>
        <Pressable
          onPress={onTick}
          accessibilityRole="checkbox"
          accessibilityLabel={`${t('sheetImport.occasions.include')}, ${title}`}
          accessibilityState={{ checked: choice.ticked }}
          hitSlop={spacing.space2}
          style={[
            styles.check,
            {
              borderColor: choice.ticked ? colors.primary : colors.borderStrong,
              backgroundColor: choice.ticked ? colors.primary : undefined,
            },
          ]}
        >
          {choice.ticked ? (
            <Icon name="check" size={icon.size - spacing.space3} color={colors.primaryText} />
          ) : null}
        </Pressable>
        <Pressable
          onPress={onOpen}
          disabled={count === 0}
          accessibilityRole="button"
          accessibilityLabel={`${t('sheetImport.occasions.showRows')}, ${title}, ${countLabel}`}
          accessibilityState={{ expanded: open, disabled: count === 0 }}
          style={styles.headPress}
        >
          <View style={styles.text}>
            <Text numberOfLines={2} style={[styles.strong, { color: titleColor }]}>
              {title}
            </Text>
            {entry === null ? (
              <Text style={[styles.caption, { color: colors.textMuted }]}>
                {t('sheetImport.occasions.noneHint')}
              </Text>
            ) : (
              <OccasionCaption
                type={t(`occasions:types.${entry.occasion.type}`)}
                date={
                  entry.occasion.date
                    ? formatCalendarDate(entry.occasion.date, i18n.language)
                    : null
                }
                color={colors.textMuted}
              />
            )}
          </View>
          <View style={styles.end}>
            {count > 0 ? (
              <Text style={[styles.strong, styles.number, { color: titleColor }]}>
                {LTR(formatAmount(totalMinor, i18n.language === 'en' ? 'en' : 'ar'))}
              </Text>
            ) : null}
            <Text style={[styles.caption, { color: colors.textMuted }]}>{countLabel}</Text>
          </View>
          <View style={[count === 0 && styles.hidden, open && styles.upsideDown]}>
            <Icon name="chevronDown" size={icon.size - spacing.space2} color={colors.textMuted} />
          </View>
        </Pressable>
      </View>
      {entry !== null && entry.existingId !== null ? (
        <View style={styles.existing}>
          <Text style={[styles.caption, { color: colors.success }]}>
            {t('sheetImport.occasions.existing')}
          </Text>
          {choice.ticked ? (
            <Pressable
              onPress={onChoose}
              accessibilityRole="button"
              accessibilityLabel={`${title}, ${t(
                createNew ? 'sheetImport.occasions.createNew' : 'sheetImport.occasions.addInto',
              )}`}
              hitSlop={spacing.space3}
              style={styles.choice}
            >
              <IconWords
                keepDeepTail
                end={
                  <Icon
                    name="chevronDown"
                    size={icon.size - spacing.space3}
                    color={colors.success}
                  />
                }
                style={[styles.caption, { color: colors.success }]}
              >
                {t(createNew ? 'sheetImport.occasions.createNew' : 'sheetImport.occasions.addInto')}
              </IconWords>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** One of an occasion's transactions, to look at: the ticks are the review's. */
const Row = memo(function Row({
  item,
  recorded,
  lostOccasion,
}: {
  item: ImportItem;
  recorded: boolean;
  lostOccasion: string | undefined;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation(['settings', 'transactions']);
  const amount =
    item.amountMinor !== null
      ? formatAmount(item.amountMinor, i18n.language === 'en' ? 'en' : 'ar')
      : item.amountText.trim() || '-';
  const paid = item.direction === 'PAID';
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.body, { color: colors.textPrimary }]}>
          {item.name.trim() || t('sheetImport.review.noName')}
        </Text>
        <Text style={[styles.caption, { color: paid ? colors.paid : colors.received }]}>
          {t(paid ? 'transactions:direction.paid' : 'transactions:direction.received')}
        </Text>
        {lostOccasion !== undefined ? (
          <Text style={[styles.caption, { color: colors.warning }]}>
            {t('sheetImport.occasions.unclear', { name: lostOccasion })}
          </Text>
        ) : null}
        {recorded ? (
          <Text style={[styles.caption, { color: colors.warning }]}>
            {t('sheetImport.occasions.recorded')}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.strong, styles.number, { color: colors.textPrimary }]}>
        {LTR(amount)}
      </Text>
    </View>
  );
});

const useStyles = createStyles((t) => ({
  above: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.space3,
  },
  // As tall as its rows, up to the sheet's cap; then the rows scroll.
  list: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: spacing.space4 },
  group: { paddingBottom: spacing.space3 },
  head: { paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, gap: spacing.space1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  headPress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  // Under the name, past the checkbox; the choice at the line's end.
  existing: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.space2,
    paddingStart: 22 + spacing.space3,
  },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `flex-start`: Text children keep the language start edge in RTL (bug-035).
  text: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 2 },
  end: { alignItems: 'flex-end', flexShrink: 0 },
  hidden: { opacity: 0 },
  upsideDown: { transform: [{ rotate: '180deg' }] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space2,
  },
  inset: { paddingHorizontal: spacing.space3 },
  insetEnd: { paddingBottom: spacing.space3 },
  boxTop: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  boxBottom: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
  separator: { height: hairlineWidth, marginHorizontal: spacing.space3 },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  body: { fontFamily: t.fontFamily, ...t.typography.body },
  number: { fontVariant: ['tabular-nums'] },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption },
  action: {
    fontFamily: t.fontFamily,
    ...t.typography.caption,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
