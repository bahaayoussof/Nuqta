import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type BoldIconName } from './Icon';
import { createStyles, hairlineWidth, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

/**
 * Canonical BottomNavigation (DESIGN.md §19, Stitch `persons_list_canonical`). The order and
 * icons are fixed here. A `comingSoon` tab (feature not built, DA6) is dimmed, announced as
 * disabled with a hint, and only calls its `onPress` (the caller shows a toast) — it never
 * navigates. Active state is label weight + Bold icon + `selected`, never color alone; every
 * other tab, coming-soon included, draws Broken (spec 009 FR-004/FR-009).
 */
export type BottomTabName = 'home' | 'persons' | 'transactions' | 'occasions' | 'settings';

const CANONICAL: { name: BottomTabName; icon: BoldIconName }[] = [
  { name: 'home', icon: 'home' },
  { name: 'persons', icon: 'users' },
  { name: 'transactions', icon: 'bill' },
  { name: 'occasions', icon: 'confetti' },
  { name: 'settings', icon: 'settings' },
];

const LABEL_MAX_FONT_SCALE = 1.3;
/** Letters a short label counts as at large text, so its tab keeps a comfortable tap width. */
const MIN_LABEL_SHARE = 6;

export interface BottomNavigationTab {
  name: BottomTabName;
  selected: boolean;
  onPress: () => void;
  comingSoon?: boolean;
}

export function BottomNavigation({ tabs }: { tabs: BottomNavigationTab[] }) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation('common');
  const { typography } = useLanguageTokens();
  // Larger text: a fifth of the bar is too narrow for "Transactions" (phone test, Dec 24), so each
  // tab's share follows its label's length. At the normal size the shares stay equal.
  const largeText = useWindowDimensions().fontScale > 1;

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
      {CANONICAL.map(({ name, icon: iconName }) => {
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
            style={[styles.tab, largeText && { flexGrow: Math.max(label.length, MIN_LABEL_SHARE) }]}
          >
            <Icon name={iconName} variant={tab.selected ? 'bold' : 'broken'} color={color} />
            <Text
              // Five labels must share one row: past 1.3× they pushed the Settings tab off-screen
              // at the largest font size (010 T016). Screen content still scales fully.
              maxFontSizeMultiplier={LABEL_MAX_FONT_SCALE}
              numberOfLines={1}
              // A label that still does not fit (a narrow phone) shrinks instead of losing letters.
              adjustsFontSizeToFit
              minimumFontScale={0.7}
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

const useStyles = createStyles((t) => ({
  bar: {
    flexDirection: 'row',
    borderTopWidth: hairlineWidth,
    paddingTop: spacing.space2,
    // With the tabs sharing the width, this keeps the icons where they were.
    paddingHorizontal: spacing.space1,
  },
  // Equal shares of the bar: a tap between two icons opens the nearer tab (audit Dec 24, #29).
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.space1,
    minWidth: 44,
    minHeight: 38,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
}));
