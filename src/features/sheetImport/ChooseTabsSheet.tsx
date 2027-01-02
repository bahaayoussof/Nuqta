import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { AppFlatList } from '@/components/AppFlatList';
import { BottomSheet } from '@/components/BottomSheet';
import { GroupedRow } from '@/components/GroupedRow';
import { stripBidi } from '@/lib/bidi';
import { countForm } from '@/lib/countForm';
import { formatAmount } from '@/lib/money';
import { createStyles, spacing, useColors } from '@/theme/tokens';

import type { SheetTab } from './tabs';
import { TickMark } from './TickMark';

const LTR = (text: string) => `\u2066${text}\u2069`;

/**
 * After the file, when it has several tabs to read (spec 019; Zaki's drawing, Jan 2): which of them
 * to bring, each with what was paid and received in it and its rows. A summary starts unticked and
 * "select all" leaves it so, since its money is in the other tabs too.
 */
export function ChooseTabsSheet({
  visible,
  tabs,
  ticks,
  onTicks,
  onClose,
  onContinue,
}: {
  visible: boolean;
  tabs: readonly SheetTab[];
  /** The ticked tabs, by `id`. */
  ticks: ReadonlySet<number>;
  onTicks: (ticks: ReadonlySet<number>) => void;
  onClose: () => void;
  onContinue: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('settings');

  const plain = tabs.filter((tab) => tab.kind !== 'summary').map((tab) => tab.id);
  const all = plain.every((id) => ticks.has(id));
  const toggle = (id: number) => {
    const next = new Set(ticks);
    if (!next.delete(id)) next.add(id);
    onTicks(next);
  };
  // A summary ticked by hand keeps its tick, unless everything is cleared.
  const tickAll = () => onTicks(new Set(all ? [] : [...ticks, ...plain]));

  return (
    <BottomSheet
      visible={visible}
      title={t('sheetImport.tabs.title')}
      closeAccessibilityLabel={t('sheetImport.close')}
      onClose={onClose}
      card={false}
      fill="content"
      above={
        <View style={styles.above}>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {t(`sheetImport.tabs.inFile.${countForm(tabs.length)}`, { n: tabs.length })}
          </Text>
          {plain.length > 0 ? (
            <Pressable onPress={tickAll} accessibilityRole="button" hitSlop={spacing.space3}>
              <Text style={[styles.action, { color: colors.textPrimary }]}>
                {t(all ? 'sheetImport.occasions.clearAll' : 'sheetImport.occasions.selectAll')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      }
      primaryAction={{
        label: t('sheetImport.pick.next'),
        onPress: onContinue,
        disabled: ticks.size === 0,
      }}
    >
      <AppFlatList
        style={styles.list}
        contentContainerStyle={styles.content}
        data={tabs}
        keyExtractor={(tab) => String(tab.id)}
        renderItem={({ item: tab }) => (
          <View style={styles.card}>
            <GroupedRow first last>
              <TabCard tab={tab} ticked={ticks.has(tab.id)} onTick={() => toggle(tab.id)} />
            </GroupedRow>
          </View>
        )}
      />
    </BottomSheet>
  );
}

function TabCard({ tab, ticked, onTick }: { tab: SheetTab; ticked: boolean; onTick: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation('settings');
  const amount = (minor: bigint) => LTR(formatAmount(minor, i18n.language === 'en' ? 'en' : 'ar'));
  const paid = t('sheetImport.tabs.paid', { amount: amount(tab.paidMinor) });
  const received = t('sheetImport.tabs.received', { amount: amount(tab.receivedMinor) });
  const why = tab.kind === 'data' ? null : t(`sheetImport.tabs.${tab.kind}`);
  const rows = t(`sheetImport.pick.rows.${countForm(tab.rows)}`, { n: tab.rows });

  return (
    <Pressable
      onPress={onTick}
      accessibilityRole="checkbox"
      accessibilityLabel={stripBidi([tab.name, why ?? `${paid}, ${received}`, rows].join(', '))}
      accessibilityState={{ checked: ticked }}
      style={styles.row}
    >
      <TickMark ticked={ticked} />
      <View style={styles.text}>
        <Text
          numberOfLines={2}
          style={[styles.strong, { color: ticked ? colors.textPrimary : colors.textSecondary }]}
        >
          {tab.name}
        </Text>
        {why !== null ? (
          <Text style={[styles.caption, { color: colors.warning }]}>{why}</Text>
        ) : (
          <Text style={[styles.caption, styles.number, { color: colors.textMuted }]}>
            <Text style={{ color: colors.paid }}>{paid}</Text>
            {' · '}
            <Text style={{ color: colors.received }}>{received}</Text>
          </Text>
        )}
      </View>
      <Text style={[styles.caption, { color: colors.textMuted }]}>{rows}</Text>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  above: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.space3,
  },
  // As tall as its cards, up to the sheet's cap; then they scroll.
  list: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: spacing.space4 },
  card: { paddingBottom: spacing.space3 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  // `flex-start`: Text children keep the language start edge in RTL (bug-035).
  text: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 2 },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  number: { fontVariant: ['tabular-nums'] },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption },
  action: {
    fontFamily: t.fontFamily,
    ...t.typography.caption,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
