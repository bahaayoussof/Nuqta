import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { CashFlowSummary } from '@/design-system/CashFlowSummary';
import { EmptyState } from '@/design-system/EmptyState';
import { Fab, FAB_CLEARANCE } from '@/design-system/Fab';
import { FormGroup } from '@/design-system/FormGroup';
import { GroupedRow } from '@/design-system/GroupedRow';
import type { IconName } from '@/design-system/Icon';
import { MonthlyBars } from '@/design-system/MonthlyBars';
import { SettingsRow } from '@/design-system/SettingsRow';
import { TransactionRow } from '@/design-system/TransactionRow';
import { WORDMARK_ASPECT, Wordmark } from '@/design-system/Wordmark';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { useLinkedAccount } from '@/features/backup/useBackup';
import { useProfile } from '@/features/profile/useProfile';
import { useDashboard } from '@/features/home/useDashboard';
import { formatMonthName } from '@/lib/dates';
import { formatAmount, formatCompactAmount } from '@/lib/money';

const ADDS: { key: 'transaction' | 'person' | 'occasion'; icon: IconName; href: Href }[] = [
  { key: 'transaction', icon: 'billPlus', href: '/transaction/new' as Href },
  { key: 'person', icon: 'userPlus', href: '/person/new' as Href },
  { key: 'occasion', icon: 'gift', href: '/occasion/new' as Href },
];

const HEADER_WORDMARK_HEIGHT = 30;
const HEADER_WORDMARK_WIDTH = HEADER_WORDMARK_HEIGHT / WORDMARK_ASPECT;

/**
 * Home dashboard (008, DESIGN.md §25): wordmark header, greeting, then the dashboard blocks.
 * Reads only: every action is navigation (FR-009).
 */
export default function HomeScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation('home');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useProfile();
  const { data: account } = useLinkedAccount();
  const { loading, error, retry, summary, recent, months } = useDashboard();
  // The linked Google account's name and photo lead; the local display name is the fallback.
  const name = account?.name?.trim() || profile?.displayName?.trim();
  const photo = account?.photo ?? null;
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const received = t('transactions:direction.received');
  const paid = t('transactions:direction.paid');
  const currency = t('common:currency.EGP');
  const [adding, setAdding] = useState(false);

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
        <CashFlowSummary
          title={t('card.title')}
          receivedLabel={received}
          paidLabel={paid}
          currencyLabel={currency}
          receivedMinor={summary.receivedMinor}
          paidMinor={summary.paidMinor}
          netMinor={summary.netMinor}
          direction={summary.direction}
          directionLabel={t(`card.${summary.direction}`)}
        />
        <MonthlyBars
          title={t('chart.title')}
          receivedLabel={received}
          paidLabel={paid}
          months={months.map(({ year, month, receivedMinor, paidMinor }) => {
            const label = formatMonthName(year, month, language);
            return {
              label,
              valueLabel: t('chart.pair', {
                received: formatCompactAmount(receivedMinor, language),
                paid: formatCompactAmount(paidMinor, language),
              }),
              accessibilityLabel: `${label}, ${received} ${formatAmount(receivedMinor, language)} ${currency}, ${paid} ${formatAmount(paidMinor, language)} ${currency}`,
              receivedMinor,
              paidMinor,
            };
          })}
        />
        <View>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t('recent.title')}
            </Text>
            <Button
              label={t('recent.seeAll')}
              variant="neutral"
              size="compact"
              fullWidth={false}
              onPress={() => router.push('/transactions' as Href)}
            />
          </View>
          {recent.length === 0 ? (
            <EmptyState title={t('recent.empty')} />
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
      <View
        style={[styles.header, { paddingTop: insets.top }]}
        accessibilityRole="header"
        accessibilityLabel={t('header.title')}
      >
        <View style={styles.headerRow}>
          <Wordmark width={HEADER_WORDMARK_WIDTH} color={colors.textPrimary} />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.greetingRow}>
          {photo ? (
            <Image
              testID="home-google-photo"
              source={{ uri: photo }}
              style={[styles.photo, { backgroundColor: colors.surfaceSubtle }]}
              accessibilityIgnoresInvertColors
            />
          ) : null}
          <View style={styles.greeting}>
            <Text style={[styles.greetingTitle, { color: colors.textPrimary }]}>
              {name ? t('greeting.named', { name }) : t('greeting.plain')}
            </Text>
          </View>
        </View>
        {body}
      </ScrollView>
      <Fab icon="plus" accessibilityLabel={t('common:add.any')} onPress={() => setAdding(true)} />
      {/* Home adds anything: the three adds, each opening its own form (owner, 2026-12-10). */}
      <BottomSheet
        visible={adding}
        title={t('common:add.any')}
        icon="plus"
        closeAccessibilityLabel={t('transactions:form.close')}
        onClose={() => setAdding(false)}
      >
        <FormGroup>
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
        </FormGroup>
      </BottomSheet>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  header: {
    width: '100%',
  },
  headerRow: {
    height: 56,
    paddingHorizontal: spacing.space4,
    direction: 'ltr',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.space4,
    paddingBottom: FAB_CLEARANCE,
    gap: spacing.space4,
  },
  // Start-edge Text column (cerebrum bug-035: parent alignItems, not textAlign).
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
  },
  greeting: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  photo: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.space2,
  },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  greetingTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.headline.fontSize,
    fontWeight: t.typography.headline.fontWeight,
    lineHeight: t.typography.headline.lineHeight,
  },
  tagline: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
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
