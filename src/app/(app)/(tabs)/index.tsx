import { useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View, type ScrollView } from 'react-native';

import { AppScrollView } from '@/design-system/AppScrollView';
import { CardSheet } from '@/design-system/CardSheet';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { Fab, FAB_CLEARANCE } from '@/design-system/Fab';
import { GroupedRow } from '@/design-system/GroupedRow';
import { HomeHeroCard } from '@/design-system/HomeHeroCard';
import type { IconName } from '@/design-system/Icon';
import { MonthlyBars } from '@/design-system/MonthlyBars';
import { SettingsRow } from '@/design-system/SettingsRow';
import { TransactionRow } from '@/design-system/TransactionRow';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { BackupWarning } from '@/features/backup/BackupWarning';
import { useLinkedAccount } from '@/features/backup/useBackup';
import { useProfile } from '@/features/profile/useProfile';
import { useDashboard } from '@/features/home/useDashboard';
import { HomeTour } from '@/features/onboarding/HomeTour';
import { formatMonthName } from '@/lib/dates';
import { formatAmount } from '@/lib/money';

const ADDS: { key: 'transaction' | 'person' | 'occasion'; icon: IconName; href: Href }[] = [
  { key: 'transaction', icon: 'billPlus', href: '/transaction/new' as Href },
  { key: 'person', icon: 'userPlus', href: '/person/new' as Href },
  { key: 'occasion', icon: 'gift', href: '/occasion/new' as Href },
];

/**
 * Home dashboard (008, DESIGN.md §25): hero card, then the dashboard blocks.
 * Reads only: every action is navigation (FR-009).
 */
export default function HomeScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation('home');
  const colors = useColors();
  const router = useRouter();
  const { profile } = useProfile();
  const { data: account } = useLinkedAccount();
  const { loading, error, retry, owedToMe, iOwe, net, recent, months } = useDashboard();
  // The notebook's own name leads (set from Google on linking, editable on the account screen);
  // the linked Google account's name covers a link made before it was kept.
  const name = profile?.displayName?.trim() || account?.name?.trim();
  const greeting = name ? t('greeting.named', { name }) : t('greeting.plain');
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const chartIn = t('chart.in');
  const chartOut = t('chart.out');
  const currency = t('common:currency.EGP');
  const [adding, setAdding] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const netRef = useRef<View>(null);
  const chartRef = useRef<View>(null);
  const hasChart = months.some((m) => m.receivedMinor + m.paidMinor > 0n);
  const addRef = useRef<View>(null);
  const recentRef = useRef<View>(null);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
  } else if (error) {
    body = (
      <View style={styles.error}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t('transactions:loadFailed')}
        </Text>
        <Button
          label={t('transactions:retry')}
          variant="secondary"
          fullWidth={false}
          onPress={retry}
        />
      </View>
    );
  } else {
    body = (
      <>
        {hasChart ? (
          <View ref={chartRef} collapsable={false}>
            <MonthlyBars
              title={t('chart.title')}
              receivedLabel={chartIn}
              paidLabel={chartOut}
              months={months.map(({ year, month, receivedMinor, paidMinor }) => {
                const label = formatMonthName(year, month, language);
                return {
                  label,
                  accessibilityLabel: `${label}, ${chartIn} ${formatAmount(receivedMinor, language)} ${currency}, ${chartOut} ${formatAmount(paidMinor, language)} ${currency}`,
                  receivedMinor,
                  paidMinor,
                };
              })}
            />
          </View>
        ) : null}
        <View ref={recentRef} collapsable={false}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t('recent.title')}
            </Text>
            {recent.length > 0 ? (
              <Pressable
                onPress={() => router.push('/transactions' as Href)}
                accessibilityRole="button"
                accessibilityLabel={t('recent.seeAll')}
                style={({ pressed }) => [styles.seeAllButton, pressed && styles.seeAllPressed]}
              >
                <Text style={[styles.seeAllText, { color: colors.primary }]}>
                  {t('recent.seeAll')}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {recent.length === 0 ? (
            <EmptyState icon="bill" title={t('recent.empty')} />
          ) : (
            recent.map((tx, index) => (
              <GroupedRow key={tx.id} first={index === 0} last={index === recent.length - 1}>
                <TransactionRow
                  personName={tx.personName}
                  amountMinor={tx.amountMinor}
                  direction={tx.direction}
                  occasionTitle={tx.occasionTitle}
                  date={tx.date}
                  onPress={() => router.push(`/transaction/${tx.id}` as Href)}
                />
              </GroupedRow>
            ))
          )}
        </View>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        <HomeHeroCard
          greeting={greeting}
          owedToMe={owedToMe}
          iOwe={iOwe}
          net={net}
          netRef={netRef}
          onPressOwedToMe={() => router.push(`/persons?filter=negative&at=${Date.now()}` as Href)}
          onPressIOwe={() => router.push(`/persons?filter=positive&at=${Date.now()}` as Href)}
        />
        <View style={styles.lowerContent}>
          <BackupWarning />
          {body}
        </View>
      </AppScrollView>
      <Fab ref={addRef} accessibilityLabel={t('common:add.any')} onPress={() => setAdding(true)} />
      <HomeTour
        ready={!loading && !error}
        hasChart={hasChart}
        scrollRef={scrollRef}
        netRef={netRef}
        recentRef={recentRef}
        chartRef={chartRef}
        addRef={addRef}
      />
      {/* Home adds anything: the three adds, each opening its own form (owner, 2026-12-10). */}
      <CardSheet
        visible={adding}
        title={t('common:add.any')}
        closeAccessibilityLabel={t('transactions:form.close')}
        onClose={() => setAdding(false)}
      >
        {ADDS.map(({ key, icon, href }) => (
          <SettingsRow
            key={key}
            icon={icon}
            label={t(`common:add.${key}`)}
            onPress={() => {
              setAdding(false);
              router.push(href);
            }}
          />
        ))}
      </CardSheet>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  content: {
    paddingBottom: FAB_CLEARANCE,
  },
  lowerContent: {
    padding: spacing.space4,
    gap: spacing.space4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    paddingBottom: spacing.space2,
  },
  seeAllButton: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  seeAllPressed: {
    opacity: 0.7,
  },
  seeAllText: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    fontWeight: '500',
  },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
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
