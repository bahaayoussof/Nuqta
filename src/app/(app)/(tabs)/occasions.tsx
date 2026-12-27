import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { memo, useCallback, useDeferredValue, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View, type ViewInstance } from 'react-native';

import { AppFlatList } from '@/components/AppFlatList';
import { AppHeader } from '@/components/AppHeader';
import { Fab, FAB_CLEARANCE, FAB_SIZE } from '@/components/Fab';
import { GroupedRow } from '@/components/GroupedRow';
import { OccasionListHero } from '@/features/occasions/OccasionListHero';
import { OccasionRow } from '@/features/occasions/OccasionRow';
import { SearchInput } from '@/components/SearchInput';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';
import { occasionTypeIcon } from '@/features/occasions/occasionTypes';
import { SectionTour } from '@/features/onboarding/SectionTour';
import { occasionsMutationKeys, useOccasionsPage } from '@/features/occasions/useOccasions';
import { AddOrImportSheet } from '@/features/sheetImport/AddOrImportSheet';
import { useMutationToast } from '@/hooks/useMutationToast';
import { countForm } from '@/lib/countForm';
import { formatCalendarDate, todayIso } from '@/lib/dates';
import type { OccasionPageItem } from '@/services/occasions/occasionsRepository';

/** What the row and the card on top both show of an occasion. */
function useOccasionProps() {
  const { t, i18n } = useTranslation('occasions');
  return (occasion: OccasionPageItem) => ({
    title: occasion.title,
    type: t(`types.${occasion.type}`),
    date: occasion.date ? formatCalendarDate(occasion.date, i18n.language) : null,
    icon: occasionTypeIcon[occasion.type],
    totalMinor: occasion.totalMinor,
    count: occasion.transactionCount,
    // `countForm`, never i18next plurals (Hermes has no Intl.PluralRules).
    countLabel: t(`row.transactions.${countForm(occasion.transactionCount)}`, {
      n: occasion.transactionCount,
    }),
  });
}

/**
 * One list row. Memoized with a stable `onOpen`, so a keystroke or a toast does not re-render every
 * mounted row; a row still updates on its own when the language or color scheme changes (its hooks
 * subscribe).
 */
const OccasionListRow = memo(function OccasionListRow({
  occasion,
  first,
  last,
  onOpen,
  cardRef,
  totalRef,
}: {
  occasion: OccasionPageItem;
  first: boolean;
  last: boolean;
  onOpen: (id: string) => void;
  /** Tour targets, on the first row when no occasion is on top: the card, its total and count. */
  cardRef?: RefObject<ViewInstance | null>;
  totalRef?: RefObject<ViewInstance | null>;
}) {
  const shown = useOccasionProps()(occasion);
  const row = (
    <GroupedRow first={first} last={last}>
      <OccasionRow {...shown} onPress={() => onOpen(occasion.id)} totalRef={totalRef} />
    </GroupedRow>
  );
  return cardRef ? (
    <View ref={cardRef} collapsable={false}>
      {row}
    </View>
  ) : (
    row
  );
});

/**
 * Occasions List (spec US2, DESIGN.md §33, Stitch `occasions_list`): title-only root header,
 * the add-occasion FAB (owner, 2026-12-10), title search (no filter action), the next or latest
 * occasion on a card of its own, then the others (newest date first, undated last) on one grouped
 * surface, footnote. A search shows its results as rows only. Loading / error / empty / no-results follow the
 * shared states (§43).
 */
export default function OccasionsScreen() {
  const styles = useStyles();
  const { t } = useTranslation('occasions');
  const colors = useColors();
  const router = useRouter();
  const [query, setQuery] = useState('');
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const deferredQuery = useDeferredValue(query);
  // Read again when the tab comes into view: a new day can bring another occasion to the top.
  const [today, setToday] = useState(() => todayIso());
  useFocusEffect(useCallback(() => setToday(todayIso()), []));
  // SQL-paged occasions for this search: the screen holds the loaded pages only.
  const {
    featured,
    occasions,
    total,
    totalAll,
    loading,
    error,
    retry,
    fetchNextPage,
    hasMore,
    isFetchingNextPage,
  } = useOccasionsPage({ query: deferredQuery, today });
  const occasionProps = useOccasionProps();

  // "تم حفظ المناسبة" / "تم حذف المناسبة" after returning from a save or a delete.
  const saved = useMutationToast(occasionsMutationKeys.save);
  const deleted = useMutationToast(occasionsMutationKeys.archive);

  const openAddOccasion = () => router.push('/occasion/new' as Href);
  // With nothing listed yet, the FAB offers the import too.
  const [adding, setAdding] = useState(false);
  const addOccasion = () =>
    !loading && !error && totalAll === 0 ? setAdding(true) : openAddOccasion();
  const addRef = useRef<ViewInstance>(null);
  const cardRef = useRef<ViewInstance>(null);
  const totalRef = useRef<ViewInstance>(null);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
  } else if (error) {
    body = (
      <StateView
        icon="alert"
        title={t('loadFailed')}
        action={{ label: t('retry'), onPress: retry }}
      />
    );
  } else if (totalAll === 0) {
    body = <StateView icon="calendar" title={t('empty.title')} body={t('empty.body')} />;
  } else if (total === 0) {
    body = (
      <StateView
        icon="search"
        title={t('noResults.title')}
        action={{ label: t('noResults.action'), onPress: () => setQuery('') }}
      />
    );
  } else {
    body = null;
  }
  // Virtualized like the Persons list: only the rows on screen (and a few around them) are mounted,
  // instead of every occasion inside one ScrollView.
  const rows = !loading && !error && occasions.length > 0 ? occasions : [];
  const onTop = !loading && !error ? featured : null;
  const nothing = !onTop && rows.length === 0;
  // The tour points at the card on top, or at the first row when there is none.
  const firstShown = onTop ?? rows[0];
  const rowsFirst = !onTop;
  const lastIndex = rows.length - 1;
  const openOccasion = useCallback(
    (id: string) => router.push(`/occasion/${id}` as Href),
    [router],
  );
  const renderItem = useCallback(
    ({ item, index }: { item: OccasionPageItem; index: number }) => (
      <OccasionListRow
        occasion={item}
        first={index === 0}
        last={index === lastIndex}
        onOpen={openOccasion}
        cardRef={rowsFirst && index === 0 ? cardRef : undefined}
        totalRef={rowsFirst && index === 0 ? totalRef : undefined}
      />
    ),
    [lastIndex, openOccasion, rowsFirst],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <View style={styles.body}>
        <AppFlatList
          data={rows}
          keyExtractor={(occasion) => occasion.id}
          contentContainerStyle={[styles.content, !loading && nothing && styles.centered]}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={hideToasts}
          initialNumToRender={12}
          windowSize={7}
          onEndReached={() => {
            if (hasMore && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <View style={[styles.header, onTop && rows.length > 0 && styles.headerTitled]}>
              <SearchInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('searchPlaceholder')}
                clearAccessibilityLabel={t('searchClear')}
              />
              {onTop ? (
                <OccasionListHero
                  {...occasionProps(onTop)}
                  label={t(onTop.upcoming ? 'list.next' : 'list.latest')}
                  onPress={() => openOccasion(onTop.id)}
                  ref={cardRef}
                  totalRef={totalRef}
                />
              ) : null}
              {onTop && rows.length > 0 ? (
                <Text
                  testID="occasions-heading"
                  accessibilityRole="header"
                  style={[styles.heading, { color: colors.textSecondary }]}
                >
                  {t('list.heading')}
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={body ?? undefined}
          renderItem={renderItem}
          ListFooterComponent={
            <>
              {!nothing ? (
                <Text style={[styles.caption, styles.footnote, { color: colors.textMuted }]}>
                  {t('footnote')}
                </Text>
              ) : null}
              {isFetchingNextPage ? (
                <ActivityIndicator color={colors.primary} style={styles.loading} />
              ) : null}
            </>
          }
        />
        <ToastOverlay>
          <Toast visible={saved} message={t('toast.saved')} />
          <Toast visible={deleted} message={t('toast.deleted')} />
        </ToastOverlay>
        <Fab ref={addRef} accessibilityLabel={t('common:add.occasion')} onPress={addOccasion} />
      </View>
      <AddOrImportSheet
        visible={adding}
        onClose={() => setAdding(false)}
        icon="calendar"
        label={t('common:add.occasion')}
        onAdd={openAddOccasion}
      />
      <SectionTour
        id="occasions"
        ready={!loading && !error}
        steps={[
          {
            target: addRef,
            title: t('common:tour.occasions.add.title'),
            body: t('common:tour.occasions.add.body'),
            radius: FAB_SIZE / 2,
          },
          firstShown !== undefined && {
            target: cardRef,
            title: t('common:tour.occasions.card.title'),
            body: t('common:tour.occasions.card.body'),
            radius: radius.lg, // GroupedRow card corners
          },
          // Shown only when that occasion has transactions.
          (firstShown?.transactionCount ?? 0) > 0 && {
            target: totalRef,
            title: t('common:tour.occasions.count.title'),
            body: t('common:tour.occasions.count.body'),
            radius: radius.sm,
          },
        ]}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  // A state (error, empty, no results) fills the space under the search and sits in its middle.
  centered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    padding: spacing.space4,
    paddingBottom: FAB_CLEARANCE,
  },
  header: {
    gap: spacing.space4,
    paddingBottom: spacing.space4,
  },
  headerTitled: {
    paddingBottom: spacing.space2,
  },
  heading: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    alignSelf: 'flex-start',
    marginBottom: -spacing.space1,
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
}));
