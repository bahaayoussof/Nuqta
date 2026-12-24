import { useRouter, type Href } from 'expo-router';
import {
  memo,
  useCallback,
  useDeferredValue,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View, type ViewInstance } from 'react-native';

import { AppFlatList } from '@/design-system/AppFlatList';
import { AppHeader } from '@/design-system/AppHeader';
import { Fab, useFabClearance, FAB_SIZE } from '@/design-system/Fab';
import { GroupedRow } from '@/design-system/GroupedRow';
import { OccasionRow } from '@/design-system/OccasionRow';
import { SearchInput } from '@/design-system/SearchInput';
import { StateView } from '@/design-system/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { occasionTypeIcon } from '@/features/occasions/occasionTypes';
import { SectionTour } from '@/features/onboarding/SectionTour';
import { occasionsMutationKeys, useOccasionsPage } from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { formatCalendarDate } from '@/lib/dates';
import type { OccasionPageItem } from '@/services/occasions/occasionsRepository';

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
  cardRef,
  countRef,
}: {
  occasion: OccasionPageItem;
  count: number;
  first: boolean;
  last: boolean;
  onOpen: (id: string) => void;
  /** Tour targets, on the first row only: the card and its count badge. */
  cardRef?: RefObject<ViewInstance | null>;
  countRef?: RefObject<ViewInstance | null>;
}) {
  const { t, i18n } = useTranslation('occasions');
  const row = (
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
        onPress={() => onOpen(occasion.id)}
        countRef={countRef}
      />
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
 * the add-occasion FAB (owner, 2026-12-10), title search (no filter action), total + sort caption, occasions (newest date first,
 * undated last) on one grouped surface, footnote. Loading / error / empty / no-results follow the
 * shared states (§43).
 */
export default function OccasionsScreen() {
  const styles = useStyles();
  const fabClearance = useFabClearance();
  const { t } = useTranslation('occasions');
  const colors = useColors();
  const router = useRouter();
  const [query, setQuery] = useState('');
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const deferredQuery = useDeferredValue(query);
  // SQL-paged occasions for this search: the screen holds the loaded pages only.
  const {
    occasions,
    total,
    totalAll,
    loading,
    error,
    retry,
    fetchNextPage,
    hasMore,
    isFetchingNextPage,
  } = useOccasionsPage({ query: deferredQuery });

  // "تم حفظ المناسبة" / "تم حذف المناسبة" after returning from a save or a delete.
  const saved = useMutationToast(occasionsMutationKeys.save);
  const deleted = useMutationToast(occasionsMutationKeys.archive);

  const addOccasion = () => router.push('/occasion/new' as Href);
  const addRef = useRef<ViewInstance>(null);
  const cardRef = useRef<ViewInstance>(null);
  const countRef = useRef<ViewInstance>(null);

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
  const lastIndex = rows.length - 1;
  const openOccasion = useCallback(
    (id: string) => router.push(`/occasion/${id}` as Href),
    [router],
  );
  const renderItem = useCallback(
    ({ item, index }: { item: OccasionPageItem; index: number }) => (
      <OccasionListRow
        occasion={item}
        count={item.transactionCount}
        first={index === 0}
        last={index === lastIndex}
        onOpen={openOccasion}
        cardRef={index === 0 ? cardRef : undefined}
        countRef={index === 0 ? countRef : undefined}
      />
    ),
    [lastIndex, openOccasion],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <View style={styles.body}>
        <AppFlatList
          data={rows}
          keyExtractor={(occasion) => occasion.id}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: fabClearance },
            !loading && rows.length === 0 && styles.centered,
          ]}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={hideToasts}
          initialNumToRender={12}
          windowSize={7}
          onEndReached={() => {
            if (hasMore && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <View style={styles.header}>
              <SearchInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('searchPlaceholder')}
                clearAccessibilityLabel={t('searchClear')}
              />
            </View>
          }
          ListEmptyComponent={body ?? undefined}
          renderItem={renderItem}
          ListFooterComponent={
            <>
              {rows.length > 0 ? (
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
          rows.length > 0 && {
            target: cardRef,
            title: t('common:tour.occasions.card.title'),
            body: t('common:tour.occasions.card.body'),
            radius: radius.lg, // GroupedRow card corners
          },
          rows.length > 0 && {
            target: countRef,
            title: t('common:tour.occasions.count.title'),
            body: t('common:tour.occasions.count.body'),
            radius: radius.badge,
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
  },
  header: {
    gap: spacing.space4,
    paddingBottom: spacing.space4,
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
