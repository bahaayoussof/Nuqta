import {
  House,
  PartyPopper,
  ReceiptText,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fontFamily, hairlineWidth, icon, spacing, typography, useColors } from './tokens';

/**
 * Canonical BottomNavigation (DESIGN.md §19, Stitch `persons_list_canonical`). The order and
 * icons are fixed here. A `comingSoon` tab (feature not built, DA6) is dimmed, announced as
 * disabled with a hint, and only calls its `onPress` (the caller shows a toast) — it never
 * navigates. Active state is label weight + icon stroke + `selected`, never color alone.
 */
export type BottomTabName = 'home' | 'persons' | 'transactions' | 'occasions' | 'settings';

const CANONICAL: { name: BottomTabName; icon: LucideIcon }[] = [
  { name: 'home', icon: House },
  { name: 'persons', icon: Users },
  { name: 'transactions', icon: ReceiptText },
  { name: 'occasions', icon: PartyPopper },
  { name: 'settings', icon: Settings },
];

export interface BottomNavigationTab {
  name: BottomTabName;
  selected: boolean;
  onPress: () => void;
  comingSoon?: boolean;
}

export function BottomNavigation({ tabs }: { tabs: BottomNavigationTab[] }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('common');

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.divider,
          paddingBottom: insets.bottom + spacing.space1,
        },
      ]}
    >
      {CANONICAL.map(({ name, icon: Icon }) => {
        const tab = tabs.find((candidate) => candidate.name === name);
        if (!tab) return null;
        const color = tab.selected
          ? colors.textPrimary
          : tab.comingSoon
            ? colors.textDisabled
            : colors.textMuted;
        const label = t(`nav.${name}`);
        return (
          <Pressable
            key={name}
            onPress={tab.onPress}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityHint={tab.comingSoon ? t('nav.comingSoon') : undefined}
            accessibilityState={{ selected: tab.selected, disabled: tab.comingSoon }}
            style={styles.tab}
          >
            <Icon
              size={icon.size}
              strokeWidth={tab.selected ? icon.strokeWidth + 0.75 : icon.strokeWidth}
              color={color}
            />
            <Text
              style={[
                styles.label,
                { color, fontWeight: tab.selected ? typography.bodyStrong.fontWeight : '400' },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: hairlineWidth,
    paddingTop: spacing.space2,
    paddingHorizontal: spacing.space4,
  },
  tab: {
    alignItems: 'center',
    gap: spacing.space2,
    minWidth: 44,
    minHeight: 44,
  },
  label: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
});

export default BottomNavigation;
