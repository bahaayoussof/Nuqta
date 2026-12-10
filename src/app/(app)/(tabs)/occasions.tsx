import { useRouter, type Href } from 'expo-router';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { Fab, FAB_CLEARANCE } from '@/design-system/Fab';
import { GroupedRow } from '@/design-system/GroupedRow';
import { OccasionRow } from '@/design-system/OccasionRow';
import { SearchInput } from '@/design-system/SearchInput';
import { Toast } from '@/design-system/Toast';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { occasionTypeIcon } from '@/features/occasions/occasionTypes';
import { filterOccasions } from '@/features/occasions/search';
import { occasionsMutationKeys, useOccasions } from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { formatCalendarDate } from '@/lib/dates';
import type { Occasion } from '@/types/occasions';

/**
 * One list row. Memoized with a stable `onOpen`, so a keystroke or a toast does not re-render every
 * mounted row; a row still updates on its own when the language or color scheme changes (its hooks
 * subscribe).
 */
const OccasionListRow = memo(function OccasionListRow({
  occasion,
  count,
  first,
  last,
  onOpen,
}: {
  occasion: Occasion;
  count: number;
  first: boolean;
  last: boolean;
  onOpen: (id: string) => void;
}) {
  const { t, i18n } = useTranslation('occasions');
  return (
    <GroupedRow first={first} last={last}>
      <OccasionRow
        title={occasion.title}
        caption={[
          t(`types.${occasion.type}`),
          occasion.date ? formatCalendarDate(occasion.date, i18n.language) : null,
        ]
          .filter(Boolean)
          .join(' • ')}
        // 005 P9: count-neutral copy with `n` — never i18next plurals (Hermes Intl.PluralRules).
        countLabel={t('row.transactions', { n: count })}
        icon={occasionTypeIcon[occasion.type]}
        syncState={occasion.syncState}
        onPress={() => onOpen(occasion.id)}
      />
    </GroupedRow>
  );
});

/**
 * Occasions List (spec US2, DESIGN.md §33, Stitch `occasions_list`): title-only root header,
 * the add-occasion FAB (owner, 2026-12-10), title search (no filter action), total + sort caption, occasions (newest date first,
 * undated last) on one grouped surface, footnote. Loading / error / empty / no-results follow the
 * shared states (§43).
 */
export default function OccasionsScreen() {
  const styles = useStyles();
  const { t } = useTranslation('occasions');
  const colors = useColors();
  const router = useRouter();
  const { occasions, transactionCounts, loading, error, retry } = useOccasions();
  const [query, setQuery] = useState('');
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const deferredQuery = useDeferredValue(query);
  const visible = useMemo(
    () => filterOccasions(occasions, deferredQuery),
    [occasions, deferredQuery],
  );

  // "تم حفظ المناسبة" / "تم حذف المناسبة" after returning from a save or a delete.
  const saved = useMutationToast(occasionsMutationKeys.save);
  const deleted = useMutationToast(occasionsMutationKeys.archive);

  const addOccasion = () => router.push('/occasion/new' as Href);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
  } else if (error) {
    body = (
      <View style={styles.error}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t(error === 'errors.network' ? error : 'loadFailed')}
        </Text>
        <Button label={t('retry')} variant="secondary" fullWidth={false} onPress={retry} />
      </View>
    );
  } else if (occasions.length === 0) {
    body = (
      <EmptyState
        title={t('empty.title')}
        body={t('empty.body')}
        actionLabel={t('empty.action')}
        onAction={addOccasion}
      />
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        title={t('noResults.title')}
        actionLabel={t('noResults.action')}
        onAction={() => setQuery('')}
      />
    );
  } else {
    body = (
      <View style={styles.sectionHeader}>
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          {/* `n`, not `count`: `count` would route through i18next plurals (Intl.PluralRules, R8). */}
          {t('total', { n: occasions.length })}
        </Text>
        <Text style={[styles.caption, { color: colors.textMuted }]}>{t('sortedNewest')}</Text>
      </View>
    );
  }
  // Virtualized like the Persons list: only the rows on screen (and a few around them) are mounted,
  // instead of every occasion inside one ScrollView.
  const rows = !loading && !error && visible.length > 0 ? visible : [];
  const lastIndex = rows.length - 1;
  const openOccasion = useCallback(
    (id: string) => router.push(`/occasion/${id}` as Href),
    [router],
  );
  const renderItem = useCallback(
    ({ item, index }: { item: Occasion; index: number }) => (
      <OccasionListRow
        occasion={item}
        count={transactionCounts.get(item.id) ?? 0}
        first={index === 0}
        last={index === lastIndex}
        onOpen={openOccasion}
      />
    ),
    [lastIndex, openOccasion, transactionCounts],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <FlatList
        data={rows}
        keyExtractor={(occasion) => occasion.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        windowSize={7}
        ListHeaderComponent={
          <View style={styles.header}>
            <Toast visible={saved} message={t('toast.saved')} />
            <Toast visible={deleted} message={t('toast.deleted')} />
            <SearchInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('searchPlaceholder')}
              clearAccessibilityLabel={t('searchClear')}
            />
            {body}
          </View>
        }
        renderItem={renderItem}
        ListFooterComponent={
          rows.length > 0 ? (
            <Text style={[styles.caption, styles.footnote, { color: colors.textMuted }]}>
              {t('footnote')}
            </Text>
          ) : null
        }
      />
      <Fab icon="gift" accessibilityLabel={t('common:add.occasion')} onPress={addOccasion} />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.space4,
    paddingBottom: FAB_CLEARANCE,
  },
  header: {
    gap: spacing.space4,
    paddingBottom: spacing.space4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.space1,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  footnote: {
    textAlign: 'center',
    paddingTop: spacing.space4,
  },
  loading: {
    paddingVertical: spacing.space8,
  },
  error: {
    alignItems: 'center',
    gap: spacing.space3,
    paddingVertical: spacing.space8,
  },
  errorText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
}));
