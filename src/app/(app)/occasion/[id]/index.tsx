import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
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
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { AppFlatList } from '@/components/AppFlatList';
import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/BottomSheet';
import { Fab, FAB_CLEARANCE } from '@/components/Fab';
import { Icon, type IconName } from '@/components/Icon';
import { NotesCard } from '@/components/NotesCard';
import { OccasionHeroCard } from '@/features/occasions/OccasionHeroCard';
import { StateView } from '@/components/StateView';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { TransactionRow } from '@/components/TransactionRow';
import {
  createStyles,
  icon,
  spacing,
  useColors,
  useElevationScheme,
  useHeaderDivider,
} from '@/theme/tokens';
import { filterOccasionTransactions } from '@/features/occasions/search';
import { useProfile } from '@/features/profile/useProfile';
import {
  occasionsMutationKeys,
  useArchiveOccasion,
  useOccasion,
} from '@/features/occasions/useOccasions';
import { useMutationToast } from '@/hooks/useMutationToast';
import { transactionsMutationKeys } from '@/features/transactions/useTransactions';
import { formatCalendarDate } from '@/lib/dates';

function HeaderCircleButton({
  icon: iconName,
  accessibilityLabel,
  onPress,
  isDark,
  iconColor,
  borderColor,
  backgroundColor,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  isDark: boolean;
  iconColor: string;
  borderColor: string;
  backgroundColor: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={spacing.space1}
      style={({ pressed }) => [
        styles.headerCircle,
        {
          backgroundColor,
          borderColor,
          opacity: pressed ? (isDark ? 0.75 : 0.85) : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Icon name={iconName} size={icon.size - spacing.space1} color={iconColor} />
    </Pressable>
  );
}

const HISTORY_BUTTON = 44;
const HISTORY_GAP = 8;
const SEARCH_ANIMATION_MS = 240;

/**
 * The «المعاملات» header: title, search and sort buttons. Search opens a field on the same row:
 * the title fades out, the field grows over its place and the sort button stays at the end edge.
 * Its × clears the query and closes it; so does Android back, before leaving the screen.
 */
function HistoryHeader({
  title,
  sortOrder,
  onToggleSort,
  query,
  onQueryChange,
  searchable,
}: {
  title: string;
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

  const buttonBg = isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surface;
  const buttonBorder = isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault;
  const iconColor = isDark ? '#F4F7FB' : colors.textPrimary;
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

  const openWidth = Math.max(HISTORY_BUTTON, rowWidth - HISTORY_BUTTON - HISTORY_GAP);
  const fieldWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [HISTORY_BUTTON, openWidth],
  });
  const titleOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  // The field's contents wait until it is mostly open, so they never show squeezed.
  const contentOpacity = progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] });

  const sortButton = (
    <Pressable
      onPress={onToggleSort}
      accessibilityRole="button"
      accessibilityLabel={t(sortOrder === 'newest' ? 'history.sortNewest' : 'history.sortOldest')}
      style={({ pressed }) => [
        styles.historyButton,
        {
          backgroundColor: buttonBg,
          borderColor: buttonBorder,
          opacity: pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Icon name={sortOrder === 'newest' ? 'arrowDown' : 'arrowUp'} size={16} color={iconColor} />
    </Pressable>
  );

  return (
    <View style={styles.historyHeader} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
      <Animated.View
        style={[styles.historyTitleWrap, { opacity: titleOpacity }]}
        pointerEvents={open ? 'none' : 'auto'}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      >
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.sectionTitle, { color: iconColor }]}
        >
          {title}
        </Text>
      </Animated.View>
      {searchable ? (
        <Animated.View
          style={[
            styles.searchBox,
            { width: fieldWidth, backgroundColor: buttonBg, borderColor: buttonBorder },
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
              style={({ pressed }) => [
                styles.searchOpen,
                { opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
              ]}
            >
              <Icon name="search" size={16} color={iconColor} />
            </Pressable>
          )}
        </Animated.View>
      ) : null}
      {sortButton}
    </View>
  );
}

/**
 * Occasion Details: minimal circle-action header, full-width hero card with total amount and stats,
 * sortable transaction history in card surfaces, floating add-transaction FAB, notes, and delete
 * action at the bottom. No BottomNavigation.
 */
export default function OccasionDetailsScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('occasions');
  const colors = useColors();
  const headerDividerStyle = useHeaderDivider();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useProfile();
  const { occasion, transactions, transactionsFailed, retryTransactions, loading, error, retry } =
    useOccasion(id);
  const { archive, archiving, errorKey: archiveError, reset } = useArchiveOccasion(id);
  const [confirming, setConfirming] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [query, setQuery] = useState('');
  const saved = useMutationToast(occasionsMutationKeys.save);
  const transactionSaved = useMutationToast(transactionsMutationKeys.save);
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

  const circleBg = isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surface;
  const circleBorder = isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault;
  const headerIconColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const backArrow: IconName = i18n.dir() === 'rtl' ? 'arrowRight' : 'arrowLeft';

  let body;
  let footer = null;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.state} />;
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
    // Transactions that could not be read: say so, never show a total of zero.
    body = transactionsFailed ? (
      <StateView
        icon="alert"
        title={t('transactions:loadFailed')}
        action={{ label: t('retry'), onPress: retryTransactions }}
      />
    ) : (
      <>
        <OccasionHeroCard
          title={occasion.title}
          subtitle={subtitle || undefined}
          type={occasion.type}
          totalMinor={totalMinor}
          currencyLabel={currencyLabel}
          transactionCount={transactions.length}
          lastTransactionDate={transactions[0]?.date}
        />

        <HistoryHeader
          title={t('history.title')}
          sortOrder={sortOrder}
          onToggleSort={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
          query={query}
          onQueryChange={setQuery}
          searchable={transactions.length > 0}
        />
        {transactions.length === 0 ? (
          <StateView icon="bill" title={t('history.empty.title')} body={t('history.empty.body')} />
        ) : foundTransactions.length === 0 ? (
          <StateView
            icon="search"
            title={t('history.noResults.title')}
            body={t('history.noResults.body')}
          />
        ) : null}
      </>
    );
    footer = (
      <View style={styles.footer}>
        {occasion.notes ? (
          <NotesCard title={t('details.notesTitle')} text={occasion.notes} />
        ) : null}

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
          isDark={isDark}
          iconColor={headerIconColor}
          borderColor={circleBorder}
          backgroundColor={circleBg}
        />
        {occasion && !occasion.archivedAt ? (
          <HeaderCircleButton
            icon="pen"
            accessibilityLabel={t('details.edit')}
            onPress={() => router.push(`/occasion/${id}/edit` as Href)}
            isDark={isDark}
            iconColor={headerIconColor}
            borderColor={circleBorder}
            backgroundColor={circleBg}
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
          renderItem={({ item: tx }) => (
            <View
              style={[
                styles.txCardShell,
                {
                  boxShadow: isDark
                    ? '0 10px 24px rgba(0, 0, 0, 0.32)'
                    : '0 4px 12px rgba(15, 23, 42, 0.06)',
                },
              ]}
            >
              <View
                style={[
                  styles.txCard,
                  {
                    borderWidth: isDark ? 1 : 0,
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.045)' : 'transparent',
                    backgroundColor: isDark ? '#121A24' : colors.surface,
                  },
                ]}
              >
                {isDark ? (
                  <Svg style={StyleSheet.absoluteFill} accessible={false}>
                    <Defs>
                      <LinearGradient id="occasionTxCardBg" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#151E2A" />
                        <Stop offset="1" stopColor="#121A24" />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#occasionTxCardBg)" />
                  </Svg>
                ) : null}
                <TransactionRow
                  personName={tx.personName}
                  amountMinor={tx.amountMinor}
                  direction={tx.direction}
                  occasionTitle={tx.occasionTitle}
                  date={tx.date}
                  onPress={() => router.push(`/transaction/${tx.id}` as Href)}
                />
              </View>
            </View>
          )}
          ListFooterComponent={footer ?? undefined}
          ListFooterComponentStyle={styles.grow}
        />
        <ToastOverlay>
          <Toast visible={saved} message={t('toast.saved')} />
          <Toast visible={transactionSaved} message={t('transactions:toast.saved')} />
          <Toast visible={transactionDeleted} message={t('transactions:toast.deleted')} />
        </ToastOverlay>
      </View>

      {!loading && !error && occasion && !occasion.archivedAt ? (
        <Fab
          aboveAction
          accessibilityLabel={t('details.addTransaction')}
          onPress={() => router.push(`/transaction/new?occasionId=${id}` as Href)}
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
  headerCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexGrow: 1,
  },
  // The buttons sit at the end edge; the title lies under the row, so the field can take all of it.
  historyHeader: {
    marginTop: 24,
    marginHorizontal: 20,
    minHeight: HISTORY_BUTTON,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: HISTORY_GAP,
  },
  historyTitleWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 2 * (HISTORY_BUTTON + HISTORY_GAP),
    justifyContent: 'center',
  },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
  },
  historyButton: {
    width: HISTORY_BUTTON,
    height: HISTORY_BUTTON,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The search button, and the field it grows into: glyph at the start, × at the end.
  searchBox: {
    height: HISTORY_BUTTON,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    overflow: 'hidden',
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
    fontSize: 14,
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
  txCardShell: {
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 20,
  },
  txCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  // Notes and delete; grows so the delete stays pinned to the bottom of a short screen.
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
  // The padding keeps the last row or the notes clear of the FAB, which sits above this button.
  delete: {
    marginTop: 'auto',
    paddingTop: FAB_CLEARANCE - spacing.space4,
  },
  state: {
    paddingVertical: spacing.space8,
  },
}));
