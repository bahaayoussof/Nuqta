import { createRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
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

/** The bar's tabs, for the app tour's last step: there is one bar in the app. */
export const tabBarRef = createRef<ViewInstance>();
/** In from the screen's sides, so that the tour's ring around the bar is drawn whole. */
const TOUR_INSET = 8;

const LABEL_MAX_FONT_SCALE = 1.3;
/** Below this width a fifth of the bar is as tight at the normal text size as it is at a large one. */
const NARROW = 360;
/** The least room between two labels on a tight bar. */
const LABEL_GAP = 8;
/**
 * How wide the five labels are together, as a share of their font size: Arabic measured in Tajawal
 * Medium; English in a wide system font.
 */
const LABELS_EM = { ar: 20.4, other: 22 };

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
  const { isArabic, typography } = useLanguageTokens();
  const { fontScale, width } = useWindowDimensions();
  // Larger text, or a large display size (a narrow screen): a fifth of the bar is too narrow for
  // "Transactions" (phone test, Dec 24), so each
  // tab is as wide as its label and the room left is shared equally. All five labels grow together,
  // only as far as leaves a gap between them: they touched at 1.3 (phone report, Dec 25). At the
  // normal size the shares stay equal and the size is the design's.
  const tight = fontScale > 1 || width < NARROW;
  const { fontSize, lineHeight } = typography.caption;
  const fits =
    (width - 2 * spacing.space1 - CANONICAL.length * LABEL_GAP) /
    (isArabic ? LABELS_EM.ar : LABELS_EM.other);
  const wanted = fontSize * Math.min(fontScale, LABEL_MAX_FONT_SCALE);
  const labelSize = tight ? Math.min(wanted, fits) : wanted;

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
      {/* What the tour rings: the tabs, without the phone's own gesture area under them. */}
      <View
        ref={tabBarRef}
        collapsable={false}
        pointerEvents="none"
        style={[styles.tourTarget, { bottom: insets.bottom }]}
      />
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
            style={[styles.tab, tight ? styles.tabOwnWidth : styles.tabEqual]}
          >
            <Icon name={iconName} variant={tab.selected ? 'bold' : 'broken'} color={color} />
            <Text
              // Five labels must share one row: past 1.3× they pushed the Settings tab off-screen
              // at the largest font size (010 T016). Screen content still scales fully.
              allowFontScaling={false}
              numberOfLines={1}
              // A label that still does not fit (a narrow phone) shrinks instead of losing letters.
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[
                styles.label,
                { fontSize: labelSize, lineHeight: (lineHeight * labelSize) / fontSize },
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
  tourTarget: { position: 'absolute', top: 6, left: TOUR_INSET, right: TOUR_INSET },
  // Equal shares of the bar: a tap between two icons opens the nearer tab (audit Dec 24, #29).
  tab: {
    alignItems: 'center',
    gap: spacing.space1,
    minWidth: 44,
    minHeight: 38,
  },
  tabEqual: {
    flex: 1,
  },
  // The padding stays when a label has to shrink, so two labels never touch.
  tabOwnWidth: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    paddingHorizontal: LABEL_GAP / 2,
  },
  label: {
    fontFamily: t.fontFamily,
  },
}));
