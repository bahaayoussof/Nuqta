import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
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
import { Fab, FAB_CLEARANCE, FAB_SIZE } from '@/design-system/Fab';
import { FilterChips } from '@/design-system/FilterChips';
import { PersonRow } from '@/design-system/PersonRow';
import { SearchInput } from '@/design-system/SearchInput';
import { StateView } from '@/design-system/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/design-system/Toast';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';
import { SectionTour } from '@/features/onboarding/SectionTour';
import {
  isRelationshipSelectionValid,
  RelationshipFilter,
  type RelationshipSelection,
} from '@/features/persons/RelationshipFilter';
import type { BalanceFilter } from '@/features/persons/search';
import { useMutationToast } from '@/features/persons/useMutationToast';
import {
  personsMutationKeys,
  usePersonRelationships,
  usePersonsPage,
  type PersonListItem,
} from '@/features/persons/usePersons';

const FILTERS: BalanceFilter[] = ['all', 'positive', 'negative', 'settled'];

function isBalanceFilter(value: string | undefined): value is BalanceFilter {
  return value === 'all' || value === 'positive' || value === 'negative' || value === 'settled';
}

/**
 * One list row. Memoized with a stable `onOpen`, so a keystroke, chip tap or toast no longer
 * re-renders every mounted row; a row still updates on its own when the language or color scheme
 * changes (its hooks subscribe).
 */
const PersonListRow = memo(function PersonListRow({
  person,
  onOpen,
  cardRef,
}: {
  person: PersonListItem;
  onOpen: (id: string) => void;
  /** Tour target, on the first row only. */
  cardRef?: RefObject<ViewInstance | null>;
}) {
  return (
    <PersonRow
      ref={cardRef}
      name={person.name}
      caption={person.relationship}
      balanceMinor={person.balanceMinor}
      status={person.status}
      onPress={() => onOpen(person.id)}
    />
  );
});

/**
 * Persons List (spec US1/US2, DESIGN.md §27, Stitch `persons_list_canonical`): title-only root
 * header, the add-person FAB (owner, 2026-12-10), name/relationship search, balance chips with
 * counts, persons (relationship caption) on one grouped surface, balance footnote, and a floating
 * toast under the header. Loading / error / empty / no-results follow the shared states (§43).
 */
export default function PersonsScreen() {
  const styles = useStyles();
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  // `at` changes on every tap from the Home hero, so the same filter applies again after a chip change.
  const { filter: filterParam, at: filterAt } = useLocalSearchParams<{
    filter?: string;
    at?: string;
  }>();
  const filterRequest = `${filterParam ?? ''}:${filterAt ?? ''}`;
  const [query, setQuery] = useState('');
  const [prevFilterRequest, setPrevFilterRequest] = useState(filterRequest);
  const [filter, setFilter] = useState<BalanceFilter>(() =>
    isBalanceFilter(filterParam) ? filterParam : 'all',
  );
  if (filterRequest !== prevFilterRequest) {
    setPrevFilterRequest(filterRequest);
    if (isBalanceFilter(filterParam)) {
      setFilter(filterParam);
    }
  }
  const [relationship, setRelationship] = useState<RelationshipSelection>(undefined);
  // The search field updates at once; the list follows at lower priority, so typing stays smooth.
  const deferredQuery = useDeferredValue(query);
  // SQL-paged persons for this search + filter: the screen holds the loaded pages only.
  const {
    persons,
    counts,
    total,
    loading,
    error,
    retry,
    fetchNextPage,
    hasMore,
    isFetchingNextPage,
  } = usePersonsPage({ query: deferredQuery, filter, relationship });
  const relationships = usePersonRelationships(counts.all > 0);
  // A picked group whose last person was edited or deleted goes back to everyone.
  if (relationships && !isRelationshipSelectionValid(relationship, relationships)) {
    setRelationship(undefined);
  }

  const filterLabel = (value: BalanceFilter) =>
    value === 'all' ? t('filter.all') : t(`common:balance.row.${value}`);
  const chips = FILTERS.map((value) => ({
    value,
    label: t('filter.chip', { label: filterLabel(value), n: counts[value] }),
  }));
  const clearAll = () => {
    setQuery('');
    setFilter('all');
    setRelationship(undefined);
  };

  // "تم حفظ الشخص" / "تم حذف الشخص" after returning from a save or a delete.
  const saved = useMutationToast(personsMutationKeys.save);
  const deleted = useMutationToast(personsMutationKeys.archive);

  const addPerson = () => router.push('/person/new' as Href);
  const addRef = useRef<ViewInstance>(null);
  const searchRef = useRef<ViewInstance>(null);
  const cardRef = useRef<ViewInstance>(null);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
  } else if (error) {
    body = (
      <StateView
        icon="alert"
        title={t('listError.title')}
        body={t('listError.body')}
        action={{ label: t('retry'), onPress: retry }}
      />
    );
  } else if (counts.all === 0) {
    body = (
      <StateView
        icon="users"
        title={t('empty.title')}
        body={t('empty.body')}
        action={{ label: t('empty.action'), onPress: addPerson }}
      />
    );
  } else if (total === 0) {
    body = (
      <StateView
        icon="search"
        title={t('noResults.title')}
        action={{ label: t('noResults.action'), onPress: clearAll }}
      />
    );
  } else {
    body = null;
  }
  // Virtualized: re-rendering ~430 rows on every save missed SC-002 with real balances (005 D5).
  const rows = !loading && !error && persons.length > 0 ? persons : [];
  const openPerson = useCallback((id: string) => router.push(`/person/${id}` as Href), [router]);
  // The first row carries the tour's person-card target.
  const renderItem = useCallback(
    ({ item, index }: { item: PersonListItem; index: number }) => (
      <PersonListRow
        person={item}
        onOpen={openPerson}
        cardRef={index === 0 ? cardRef : undefined}
      />
    ),
    [openPerson],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader variant="root" title={t('title')} />
      <View style={styles.body}>
        <AppFlatList
          data={rows}
          keyExtractor={(person) => person.id}
          contentContainerStyle={[styles.content, !loading && rows.length === 0 && styles.centered]}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={hideToasts}
          initialNumToRender={12}
          windowSize={7}
          onEndReached={() => {
            if (hasMore && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} style={styles.loading} />
            ) : undefined
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <View ref={searchRef} collapsable={false}>
                <SearchInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('searchPlaceholder')}
                  clearAccessibilityLabel={t('searchClear')}
                />
              </View>
              {!loading && !error && counts.all > 0 ? (
                <View style={styles.filters}>
                  <FilterChips options={chips} selected={filter} onSelect={setFilter} />
                  {relationships && relationships.groups.length > 0 ? (
                    <RelationshipFilter
                      data={relationships}
                      total={counts.all}
                      selected={relationship}
                      onSelect={setRelationship}
                    />
                  ) : null}
                </View>
              ) : null}
              {rows.length > 0 ? (
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {t('balanceFootnote')}
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={body ?? undefined}
          renderItem={renderItem}
        />
        <ToastOverlay>
          <Toast visible={saved} message={t('toast.saved')} />
          <Toast visible={deleted} message={t('toast.deleted')} />
        </ToastOverlay>
        <Fab ref={addRef} accessibilityLabel={t('common:add.person')} onPress={addPerson} />
      </View>
      <SectionTour
        id="persons"
        ready={!loading && !error}
        steps={[
          {
            target: addRef,
            title: t('common:tour.persons.add.title'),
            body: t('common:tour.persons.add.body'),
            radius: FAB_SIZE / 2,
          },
          {
            target: searchRef,
            title: t('common:tour.persons.search.title'),
            body: t('common:tour.persons.search.body'),
            radius: radius.md, // SearchInput corners
          },
          rows.length > 0 && {
            target: cardRef,
            title: t('common:tour.persons.card.title'),
            body: t('common:tour.persons.card.body'),
            radius: radius.md, // PersonRow corners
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
  // Balance chips, then the relationship chip on its own line just under them.
  filters: {
    gap: spacing.space2,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  loading: {
    paddingVertical: spacing.space8,
  },
}));
