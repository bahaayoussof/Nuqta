import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { AppScrollView } from '@/components/AppScrollView';
import { CardSheet } from '@/components/CardSheet';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Fab, useFabClearance } from '@/components/Fab';
import { GroupedRow } from '@/components/GroupedRow';
import { HomeHeroCard } from '@/features/home/HomeHeroCard';
import { HomeRecentSkeleton } from '@/features/home/HomeSkeleton';
import type { IconName } from '@/components/Icon';
import { SettingsRow } from '@/components/SettingsRow';
import { TransactionRow } from '@/components/TransactionRow';
import { useSkeleton } from '@/hooks/useSkeleton';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { BackupWarning } from '@/features/backup/BackupWarning';
import { LinkAccountCard } from '@/features/backup/LinkAccountCard';
import { useBackupActions, useBackupState, useLinkedAccount } from '@/features/backup/useBackup';
import { backupHealth } from '@/services/backup/backupHealth';
import { useProfile } from '@/features/profile/useProfile';
import { GetStarted } from '@/features/home/GetStarted';
import { useAddFromHere } from '@/features/home/useAddFromHere';
import { useDashboard } from '@/features/home/useDashboard';
import { HomeTour } from '@/features/onboarding/HomeTour';
import { useTourDone } from '@/features/onboarding/SectionTour';
import { personsCountsQueryOptions } from '@/features/persons/usePersons';
import { UpdateSheet, useHomeBusy } from '@/features/updates/UpdateSheet';

const ADDS: { key: 'transaction' | 'person' | 'occasion'; icon: IconName; href: Href }[] = [
  { key: 'transaction', icon: 'billPlus', href: '/transaction/new' as Href },
  { key: 'person', icon: 'userPlus', href: '/person/new' as Href },
  { key: 'occasion', icon: 'gift', href: '/occasion/new' as Href },
];

/**
 * Home dashboard (008, DESIGN.md §25): hero (ليك / عليك, owner 2026-12-17), then the recent
 * transactions, or the two first steps while there are none. No net balance and no monthly chart
 * on Home. Every action is navigation (FR-009) but one: linking a Google account, from its card.
 */
export default function HomeScreen() {
  const styles = useStyles();
  const fabClearance = useFabClearance();
  const { t } = useTranslation('home');
  const colors = useColors();
  const router = useRouter();
  const { profile, loading: profileLoading } = useProfile();
  const { data: account, isPending: accountLoading } = useLinkedAccount();
  const dashboard = useDashboard();
  const { error, retry, owedToMe, iOwe, recent } = dashboard;
  const loading = useSkeleton(dashboard.loading);
  // The notebook's own name leads (set from Google on linking, editable on the account screen);
  // the linked Google account's name covers a link made before it was kept.
  const name = profile?.displayName?.trim() || account?.name?.trim();
  const greeting = name ? t('greeting.named', { name }) : t('greeting.plain');
  // Until the name is read the header stays as bones: the greeting without it has no comma, and
  // would show for a moment between the two.
  const nameLoading = profileLoading || (!name && accountLoading);
  const { data: backupState } = useBackupState();
  const health = backupState ? backupHealth(backupState).kind : 'unlinked';
  const [adding, setAdding] = useState(false);
  const busy = useHomeBusy(Boolean(error));
  const { link } = useBackupActions();
  // Before the first transaction the two steps stand in for the list, once the tour is over.
  const noTransactions = recent.length === 0;
  const { data: tourDone } = useTourDone('home');
  const { data: personCounts, isPending: countingPersons } = useQuery(personsCountsQueryOptions);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const summaryRef = useRef<ViewInstance>(null);
  const addRef = useRef<ViewInstance>(null);
  const addFromHere = useAddFromHere(!loading && !error && recent.length === 0);
  // Beside the two steps the + stays plain (Zaki, Dec 29, 128-timeline-card.gif).
  const showsSteps = !loading && !error && noTransactions && tourDone === true;

  let body;
  if (loading) {
    body = <HomeRecentSkeleton />;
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
  } else if (noTransactions && tourDone !== false) {
    body =
      tourDone && !countingPersons ? (
        <GetStarted
          hasPerson={(personCounts?.all ?? 0) > 0}
          onAddPerson={() => router.push('/person/new' as Href)}
          onRecord={() => router.push('/transaction/new' as Href)}
        />
      ) : null;
  } else {
    body = (
      <>
        <View>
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
      <AppScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: fabClearance }}>
        <HomeHeroCard
          greeting={greeting}
          name={name}
          photo={account?.photo}
          alert={health === 'needs_permission' || health === 'failing'}
          owedToMe={owedToMe}
          iOwe={iOwe}
          loading={loading}
          nameLoading={nameLoading}
          summaryRef={summaryRef}
          onPressProfile={() => router.push('/(app)/backup' as Href)}
          onPressOwedToMe={() => router.push(`/persons?filter=negative&at=${Date.now()}` as Href)}
          onPressIOwe={() => router.push(`/persons?filter=positive&at=${Date.now()}` as Href)}
        />
        <View style={styles.lowerContent}>
          <BackupWarning />
          {!loading && !error && !noTransactions ? <LinkAccountCard link={link} /> : null}
          {body}
        </View>
      </AppScrollView>
      <Fab
        ref={addRef}
        accessibilityLabel={t('common:add.any')}
        label={addFromHere && !showsSteps ? t('common:add.here') : undefined}
        onPress={() => setAdding(true)}
      />
      <HomeTour
        ready={!loading && !error}
        scrollRef={scrollRef}
        summaryRef={summaryRef}
        addRef={addRef}
      />
      {/* Home adds anything: the three adds, each opening its own form (owner, 2026-12-10), then
            the import from a sheet (Zaki, Dec 28). */}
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
        <SettingsRow
          icon="fileSheet"
          label={t('common:add.import')}
          onPress={() => {
            setAdding(false);
            router.push('/(app)/sheet-import' as Href);
          }}
        />
      </CardSheet>
      <UpdateSheet blocked={busy || adding || link.isPending} />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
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
