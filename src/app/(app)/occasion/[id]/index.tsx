import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  BackHandler,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppFlatList } from '@/components/AppFlatList';
import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/BottomSheet';
import { CountedTitle } from '@/components/CountedTitle';
import { Fab, FAB_CLEARANCE } from '@/components/Fab';
import { HeaderCircleButton } from '@/components/HeaderCircleButton';
import { Icon, type IconName } from '@/components/Icon';
import { useOpenScreen } from '@/features/navigation/useOpenScreen';
import { OccasionHeroCard, OccasionHeroCardSkeleton } from '@/features/occasions/OccasionHeroCard';
import { RowCard } from '@/components/RowCard';
import { SkeletonGroup } from '@/components/Skeleton';
import {
  LIST_BUTTON,
  listButtonSlop,
  SortButton,
  useListButtonColors,
} from '@/components/SortButton';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { TransactionCard } from '@/components/TransactionCard';
import { TransactionRowSkeleton } from '@/components/TransactionRow';
import { useSkeleton } from '@/hooks/useSkeleton';
import {
  createStyles,
  spacing,
  useColors,
  useElevationScheme,
  useHeaderDivider,
} from '@/theme/tokens';
import { filterOccasionTransactions } from '@/features/occasions/search';
import { useProfile } from '@/features/profile/useProfile';
import { useArchiveOccasion, useOccasion } from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/hooks/useMutationToast';
import { transactionsMutationKeys } from '@/features/transactions/useTransactions';
import { formatCalendarDate } from '@/lib/dates';

/** The open search field; the title's row is as high from the start, so opening moves nothing. */
const SEARCH_FIELD = { height: 44, radius: 14 };
const SEARCH_ANIMATION_MS = 240;

/**
 * The «المعاملات» header: title with its count, search and sort buttons. Search opens a field on the same row:
 * the title fades out, the field grows over its place and the sort button stays at the end edge.
 * Its × clears the query and closes it; so does Android back, before leaving the screen.
 */
function HistoryHeader({
  title,
  count,
  sortOrder,
  onToggleSort,
  query,
  onQueryChange,
  searchable,
}: {
  title: string;
  /** Every transaction of the occasion, also while a search shows fewer. */
  count: number;
  sortOrder: 'newest' | 'oldest';
  onToggleSort: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  searchable: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { t, i18n } = useTranslation('occasions');
  const [open, setOpen] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const inputRef = useRef<TextInputInstance>(null);

  const { background: buttonBg, border: buttonBorder, icon: iconColor } = useListButtonColors();
  const mutedColor = colors.textMuted;

  // Width can't use the native driver, so nothing else heavy runs during the slide: the keyboard
  // comes up once the field is open, and closing clears the query (re-filtering the list) after.
  const animateTo = (toValue: 0 | 1, onDone: () => void) =>
    Animated.timing(progress, {
      toValue,
      duration: SEARCH_ANIMATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => finished && onDone());

  const openSearch = () => {
    setOpen(true);
    animateTo(1, () => inputRef.current?.focus());
  };
  const closeSearch = () => {
    inputRef.current?.blur();
    setOpen(false);
    animateTo(0, () => onQueryChange(''));
  };

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSearch();
      return true;
    });
    return () => sub.remove();
  });

  const openWidth = Math.max(LIST_BUTTON.size, rowWidth - LIST_BUTTON.size - LIST_BUTTON.gap);
  const grow = (from: number, to: number) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const titleOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  // The field's contents wait until it is mostly open, so they never show squeezed.
  const contentOpacity = progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] });

  return (
    <View style={styles.historyHeader} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
      <Animated.View
        style={[styles.historyTitleWrap, { opacity: titleOpacity }]}
        pointerEvents={open ? 'none' : 'auto'}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      >
        <CountedTitle title={title} count={count} />
      </Animated.View>
      {searchable ? (
        <Animated.View
          style={[
            styles.searchBox,
            {
              width: grow(LIST_BUTTON.size, openWidth),
              height: grow(LIST_BUTTON.size, SEARCH_FIELD.height),
              borderRadius: grow(LIST_BUTTON.radius, SEARCH_FIELD.radius),
              // Closed, the button is pressed from outside its box too (`hitSlop`).
              overflow: open ? 'hidden' : 'visible',
              backgroundColor: buttonBg,
              borderColor: buttonBorder,
            },
          ]}
        >
          {open ? (
            <Animated.View style={[styles.searchRow, { opacity: contentOpacity }]}>
              <Icon name="search" size={16} color={mutedColor} />
              <View style={styles.searchInputWrap}>
                <TextInput
                  ref={inputRef}
                  value={query}
                  onChangeText={onQueryChange}
                  accessibilityLabel={t('history.search')}
                  returnKeyType="search"
                  autoCorrect={false}
                  style={[
                    styles.searchInput,
                    { color: iconColor, textAlign: i18n.dir() === 'rtl' ? 'right' : 'left' },
                  ]}
                />
                {query ? null : (
                  <View pointerEvents="none" style={styles.searchPlaceholder}>
                    <Text numberOfLines={1} style={[styles.searchText, { color: mutedColor }]}>
                      {t('history.search')}
                    </Text>
                  </View>
                )}
              </View>
              <Pressable
                onPress={closeSearch}
                accessibilityRole="button"
                accessibilityLabel={t('history.closeSearch')}
                hitSlop={spacing.space2}
                style={[
                  styles.searchClose,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : colors.surfaceSubtle,
                  },
                ]}
              >
                <Icon name="close" size={11} color={mutedColor} />
              </Pressable>
            </Animated.View>
          ) : (
            <Pressable
              onPress={openSearch}
              accessibilityRole="button"
              accessibilityLabel={t('history.search')}
              hitSlop={listButtonSlop('end', i18n.dir() === 'rtl')}
              style={({ pressed }) => [
                styles.searchOpen,
                { opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
              ]}
            >
              <Icon name="search" size={LIST_BUTTON.icon} color={iconColor} />
            </Pressable>
          )}
        </Animated.View>
      ) : null}
      <SortButton
        order={sortOrder}
        onPress={onToggleSort}
        accessibilityLabel={t(sortOrder === 'newest' ? 'history.sortNewest' : 'history.sortOldest')}
        besideAnother={searchable}
      />
    </View>
  );
}

/**
 * Occasion Details: minimal circle-action header, full-width hero card with the total and the
 * note, sortable transaction history in card surfaces, floating add-transaction FAB, and
 * delete action at the bottom. No BottomNavigation.
 */
export default function OccasionDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('occasions');
  const colors = useColors();
  const headerDividerStyle = useHeaderDivider();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const open = useOpenScreen();
  const { profile } = useProfile();
  const {
    occasion,
    transactions,
    transactionsFailed,
    retryTransactions,
    loading: reading,
    error,
    retry,
  } = useOccasion(id);
  const loading = useSkeleton(reading);
  const { archive, archiving, errorKey: archiveError, reset } = useArchiveOccasion(id);
  const [confirming, setConfirming] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [query, setQuery] = useState('');
  const transactionDeleted = useMutationToast(transactionsMutationKeys.archive);

  const subtitle = occasion
    ? [
        t(`types.${occasion.type}`),
        occasion.date ? formatCalendarDate(occasion.date, i18n.language) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const back = () => router.back();
  const toList = () => router.dismissTo('/occasions' as Href);
  const closeSheet = () => {
    setConfirming(false);
    reset();
  };

  const currency = profile?.currency ?? '';
  const currencyLabel = t(`common:currency.${currency}`, { defaultValue: currency });

  const totalMinor = useMemo(() => {
    let sum = 0n;
    for (const tx of transactions) {
      sum += BigInt(tx.amountMinor);
    }
    return sum;
  }, [transactions]);

  const sortedTransactions = useMemo(
    () => (sortOrder === 'newest' ? transactions : [...transactions].reverse()),
    [transactions, sortOrder],
  );
  const foundTransactions = useMemo(
    () => filterOccasionTransactions(sortedTransactions, query),
    [sortedTransactions, query],
  );
  // Virtualized like the Transactions list: hundreds of rows mounted at once blanked the screen.
  const rows = !loading && !error && occasion ? foundTransactions : [];

  const backArrow: IconName = i18n.dir() === 'rtl' ? 'arrowRight' : 'arrowLeft';

  let body;
  let footer = null;
  if (loading) {
    body = (
      <>
        <OccasionHeroCardSkeleton />
        <View style={styles.historyTitleLoading}>
          <CountedTitle title={t('history.title')} count={0} />
        </View>
        <SkeletonGroup>
          {[0, 1, 2, 3, 4].map((index) => (
            <RowCard key={index}>
              <TransactionRowSkeleton index={index} />
            </RowCard>
          ))}
        </SkeletonGroup>
      </>
    );
  } else if (error || !occasion) {
    const notFound = error === 'errors.notFound';
    body = (
      <StateView
        icon={notFound ? 'calendar' : 'alert'}
        title={t(notFound ? 'errors.notFound' : 'loadFailed')}
        action={{
          label: t(notFound ? 'details.backToList' : 'retry'),
          onPress: notFound ? toList : retry,
        }}
      />
    );
  } else {
    body = (
      <>
        <OccasionHeroCard
          title={occasion.title}
          subtitle={subtitle || undefined}
          type={occasion.type}
          notes={occasion.notes}
          totalMinor={transactionsFailed ? null : totalMinor}
          currencyLabel={currencyLabel}
        />

        {/* Transactions that could not be read: say so, never show a total of zero. */}
        {transactionsFailed ? (
          <StateView
            icon="alert"
            title={t('transactions:loadFailed')}
            action={{ label: t('retry'), onPress: retryTransactions }}
          />
        ) : (
          <>
            <HistoryHeader
              title={t('history.title')}
              count={transactions.length}
              sortOrder={sortOrder}
              onToggleSort={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
              query={query}
              onQueryChange={setQuery}
              searchable={transactions.length > 0}
            />
            {transactions.length === 0 ? (
              <StateView
                icon="bill"
                title={t('history.empty.title')}
                body={t('history.empty.body')}
              />
            ) : foundTransactions.length === 0 ? (
              <StateView
                icon="search"
                title={t('history.noResults.title')}
                body={t('history.noResults.body')}
              />
            ) : null}
          </>
        )}
      </>
    );
    footer = (
      <View style={styles.footer}>
        {occasion.archivedAt ? null : (
          <View style={styles.delete}>
            <Button
              label={t('details.delete')}
              variant="destructive-outline"
              onPress={() => setConfirming(true)}
            />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + spacing.space2,
            paddingBottom: spacing.space2,
            backgroundColor: colors.background,
          },
          headerDividerStyle,
        ]}
      >
        <HeaderCircleButton
          icon={backArrow}
          accessibilityLabel={t('details.back')}
          onPress={back}
        />
        {!loading && occasion && !occasion.archivedAt ? (
          <HeaderCircleButton
            icon="pen"
            accessibilityLabel={t('details.edit')}
            onPress={() => router.push(`/occasion/${id}/edit` as Href)}
          />
        ) : null}
      </View>

      <View style={styles.list}>
        <AppFlatList
          data={rows}
          keyExtractor={(tx) => tx.id}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + spacing.space4 },
          ]}
          initialNumToRender={12}
          windowSize={7}
          onScrollBeginDrag={hideToasts}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={body}
          // An error alone on the page sits in its middle, as on the other pages.
          ListHeaderComponentStyle={error || !occasion ? styles.grow : undefined}
          renderItem={({ item: tx }) => (
            <TransactionCard
              personName={tx.personName}
              amountMinor={tx.amountMinor}
              direction={tx.direction}
              occasionTitle={tx.occasionTitle}
              date={tx.date}
              onPress={() => open(`/transaction/${tx.id}`)}
            />
          )}
          ListFooterComponent={footer ?? undefined}
          ListFooterComponentStyle={styles.grow}
        />
        <ToastOverlay>
          <Toast visible={transactionDeleted} message={t('transactions:toast.deleted')} />
        </ToastOverlay>
      </View>

      {!loading && !error && occasion && !occasion.archivedAt ? (
        <Fab
          aboveAction
          accessibilityLabel={t('details.addTransaction')}
          onPress={() => open(`/transaction/new?occasionId=${id}`)}
        />
      ) : null}

      <BottomSheet
        visible={confirming}
        title={t('delete.title')}
        message={t('delete.body')}
        closeAccessibilityLabel={t('delete.cancel')}
        onClose={closeSheet}
        primaryAction={{
          label: t('delete.confirm'),
          onPress: archive,
          loading: archiving,
          tone: 'destructive',
        }}
        cancelLabel={t('delete.cancel')}
        errorText={archiveError && !archiving ? t(archiveError) : null}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.space4,
  },
  content: {
    flexGrow: 1,
  },
  // The buttons sit at the end edge; the title lies under the row, so the field can take all of it.
  historyHeader: {
    marginTop: 24,
    marginStart: 20,
    // The last button lines up with the cards below.
    marginEnd: spacing.space4,
    minHeight: SEARCH_FIELD.height,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: LIST_BUTTON.gap,
  },
  // The same place and height as the title's row, which has no buttons to show yet.
  historyTitleLoading: {
    marginTop: 24,
    marginStart: 20,
    minHeight: SEARCH_FIELD.height,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  historyTitleWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 2 * (LIST_BUTTON.size + LIST_BUTTON.gap),
    justifyContent: 'center',
  },
  // The search button, and the field it grows into: glyph at the start, × at the end.
  searchBox: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
  },
  searchRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchOpen: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInputWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  searchInput: {
    padding: 0,
    fontFamily: t.fontFamily,
    fontSize: 14,
  },
  searchText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: 20,
  },
  searchPlaceholder: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
  },
  searchClose: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Delete; grows so the delete stays pinned to the bottom of a short screen.
  footer: {
    flexGrow: 1,
    gap: spacing.space4,
    paddingTop: spacing.space6,
    paddingHorizontal: spacing.space4,
  },
  grow: {
    flexGrow: 1,
  },
  // Pinned to the bottom when the content is short; after the history when it is long.
  // The padding keeps the last row clear of the FAB, which sits above this button.
  delete: {
    marginTop: 'auto',
    paddingTop: FAB_CLEARANCE - spacing.space4,
  },
}));
