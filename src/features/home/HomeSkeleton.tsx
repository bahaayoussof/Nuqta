import { BlurTargetView } from 'expo-blur';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, type ViewInstance } from 'react-native';

import { BottomNavigation, type BottomTabName } from '@/components/BottomNavigation';
import { Fab } from '@/components/Fab';
import { GroupedRow } from '@/components/GroupedRow';
import { SkeletonGroup } from '@/components/Skeleton';
import { TransactionRowSkeleton } from '@/components/TransactionRow';
import { createStyles, spacing, useColors } from '@/theme/tokens';

import { HomeHeroCard } from './HomeHeroCard';

const TABS: BottomTabName[] = ['home', 'persons', 'transactions', 'occasions', 'settings'];
const nothing = () => {};

/** Home's recent transactions before they are read: the title, then the rows' shapes. */
export function HomeRecentSkeleton() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('home');
  return (
    <View>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          {t('recent.title')}
        </Text>
      </View>
      <SkeletonGroup>
        {[0, 1, 2, 3, 4].map((index) => (
          <GroupedRow key={index} first={index === 0} last={index === 4}>
            <TransactionRowSkeleton index={index} />
          </GroupedRow>
        ))}
      </SkeletonGroup>
    </View>
  );
}

/**
 * The whole of Home with its tab bar, drawn while the store opens, before there is a Home to draw
 * them: the app has one loading look from the start (Zaki, Dec 29). Nothing on it works yet.
 */
export function HomeLaunchSkeleton() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const page = useRef<ViewInstance>(null);
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} pointerEvents="none">
      <BlurTargetView ref={page} style={styles.page}>
        {/* The background is inside the target, so that the bar's blur has it too. */}
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
          <HomeHeroCard greeting="" owedToMe={0n} iOwe={0n} loading />
          <View style={styles.lowerContent}>
            <HomeRecentSkeleton />
          </View>
          <Fab accessibilityLabel={t('common:add.any')} onPress={nothing} />
        </View>
      </BlurTargetView>
      <BottomNavigation
        blurTarget={page}
        tabs={TABS.map((name) => ({ name, selected: name === 'home', onPress: nothing }))}
      />
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  page: {
    flex: 1,
    overflow: 'hidden',
  },
  lowerContent: {
    padding: spacing.space4,
  },
  // As high as the loaded header with "see all", so the rows do not move when it appears.
  sectionHeader: {
    minHeight: 44 + spacing.space2,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingBottom: spacing.space2,
  },
  sectionTitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
}));
