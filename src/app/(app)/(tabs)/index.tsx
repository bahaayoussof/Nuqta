import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader, HeaderIconAction } from '@/design-system/AppHeader';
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
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { useAuth } from '@/features/auth/useAuth';
import { useDashboard } from '@/features/home/useDashboard';
import { formatMonthName } from '@/lib/dates';
import { formatAmount, formatCompactAmount } from '@/lib/money';

const ADDS: { key: 'transaction' | 'person' | 'occasion'; icon: IconName; href: Href }[] = [
  { key: 'transaction', icon: 'billPlus', href: '/transaction/new' as Href },
  { key: 'person', icon: 'userPlus', href: '/person/new' as Href },
  { key: 'occasion', icon: 'cakePlus', href: '/occasion/new' as Href },
];

/**
 * Home dashboard (008, DESIGN.md §25): root header with the account action,
 * greeting, then the dashboard blocks. Reads only: every action is navigation (FR-009).
 */
export default function HomeScreen() {
  const { t, i18n } = useTranslation('home');
  const colors = useColors();
  const router = useRouter();
  const { profile } = useAuth();
  const { loading, error, retry, summary, recent, months } = useDashboard();
  const name = profile?.displayName?.trim();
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
        <View style={styles.actions}>
          <View style={styles.action}>
            <Button
              label={t('actions.record')}
              icon="add"
              onPress={() => router.push('/transaction/new' as Href)}
            />
          </View>
          <View style={styles.action}>
            <Button
              label={t('actions.addPerson')}
              icon="userAdd"
              variant="secondary"
              onPress={() => router.push('/person/new' as Href)}
            />
          </View>
        </View>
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
                  syncState={tx.syncState}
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
      <AppHeader
        variant="root"
        title={t('header.title')}
        trailing={
          <HeaderIconAction
            icon="account"
            accessibilityLabel={t('header.account')}
            // The generated route types list `account/index.tsx` only as `/account/index`.
            onPress={() => router.push('/(app)/account' as Href)}
          />
        }
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.greeting}>
          <Text style={[styles.greetingTitle, { color: colors.textPrimary }]}>
            {name ? t('greeting.named', { name }) : t('greeting.plain')}
          </Text>
          {/* <Text style={[styles.tagline, { color: colors.textSecondary }]}>{t('tagline')}</Text> */}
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.space4,
    paddingBottom: FAB_CLEARANCE,
    gap: spacing.space4,
  },
  // Start-edge Text column (cerebrum bug-035: parent alignItems, not textAlign).
  greeting: {
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.space3,
  },
  action: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.space2,
  },
  sectionTitle: {
    fontFamily,
    fontSize: typography.bodyStrong.fontSize,
    fontWeight: typography.bodyStrong.fontWeight,
    lineHeight: typography.bodyStrong.lineHeight,
  },
  greetingTitle: {
    fontFamily,
    fontSize: typography.headline.fontSize,
    fontWeight: typography.headline.fontWeight,
    lineHeight: typography.headline.lineHeight,
  },
  tagline: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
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
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
});
