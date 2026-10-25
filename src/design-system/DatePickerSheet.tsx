import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatCalendarDate, monthGrid, parseIsoDate, todayIso, weekStartFor } from '@/lib/dates';

import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { fontFamily, hairlineWidth, icon, radius, spacing, typography, useColors } from './tokens';

/**
 * Shared date picker (DESIGN.md §10 date selector, research R5, B1 = A — no dependency): a month
 * calendar inside the shared `BottomSheet`. Month/year navigation, weekday row starting Saturday
 * (ar) / Sunday (en), today ringed, the selected day filled. Names come from `Intl` in the app
 * language, not the device's. Tapping a day calls `onSelect` (the caller closes); the clear action
 * shows only when a date is selected.
 */
export interface DatePickerSheetProps {
  visible: boolean;
  title: string;
  closeAccessibilityLabel: string;
  onClose: () => void;
  /** `YYYY-MM-DD` or `null`. */
  selected: string | null;
  onSelect: (iso: string) => void;
  clearLabel: string;
  onClear: () => void;
  navigationLabels: { prevMonth: string; nextMonth: string; prevYear: string; nextYear: string };
  /** Announced after today's date (the ring alone is visual only). */
  todayLabel: string;
}

interface VisibleMonth {
  year: number;
  month: number;
}

function initialMonth(selected: string | null): VisibleMonth {
  const { year, month } = parseIsoDate(selected ?? '') ?? parseIsoDate(todayIso())!;
  return { year, month };
}

function shiftMonth({ year, month }: VisibleMonth, delta: number): VisibleMonth {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Intl options shared by the month label and weekday names (Latin digits, no TZ shift). */
const intlOptions = { numberingSystem: 'latn', timeZone: 'UTC' } as const;

function NavButton({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={spacing.space2}
      style={[styles.nav, { backgroundColor: colors.surfaceSubtle }]}
    >
      <Icon
        size={icon.size - spacing.space2}
        strokeWidth={icon.strokeWidth}
        color={colors.textSecondary}
      />
    </Pressable>
  );
}

export function DatePickerSheet({
  visible,
  title,
  closeAccessibilityLabel,
  onClose,
  selected,
  onSelect,
  clearLabel,
  onClear,
  navigationLabels,
  todayLabel,
}: DatePickerSheetProps) {
  const colors = useColors();
  const { i18n } = useTranslation();
  const language = i18n.language;
  const rtl = i18n.dir() === 'rtl';

  // Each opening starts on the selected date's month, or today's (state reset on open).
  const [view, setView] = useState(() => initialMonth(selected));
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setView(initialMonth(selected));
  }

  const weekStart = weekStartFor(language);
  const today = todayIso();
  const monthLabel = new Intl.DateTimeFormat(language, {
    ...intlOptions,
    month: 'long',
    year: 'numeric',
  }).format(Date.UTC(view.year, view.month - 1, 1));
  const weekdayFormat = new Intl.DateTimeFormat(language, { ...intlOptions, weekday: 'short' });
  // 1 January 2023 was a Sunday (weekday 0).
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    weekdayFormat.format(Date.UTC(2023, 0, 1 + ((weekStart + i) % 7))),
  );

  // "Previous" points to the start edge: right in RTL.
  const [Prev, Next, PrevYear, NextYear] = rtl
    ? [ChevronRight, ChevronLeft, ChevronsRight, ChevronsLeft]
    : [ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight];

  return (
    <BottomSheet
      visible={visible}
      title={title}
      icon={CalendarDays}
      closeAccessibilityLabel={closeAccessibilityLabel}
      onClose={onClose}
    >
      <View style={styles.header}>
        <NavButton
          icon={PrevYear}
          label={navigationLabels.prevYear}
          onPress={() => setView(shiftMonth(view, -12))}
        />
        <NavButton
          icon={Prev}
          label={navigationLabels.prevMonth}
          onPress={() => setView(shiftMonth(view, -1))}
        />
        <Text accessibilityRole="header" style={[styles.monthLabel, { color: colors.textPrimary }]}>
          {monthLabel}
        </Text>
        <NavButton
          icon={Next}
          label={navigationLabels.nextMonth}
          onPress={() => setView(shiftMonth(view, 1))}
        />
        <NavButton
          icon={NextYear}
          label={navigationLabels.nextYear}
          onPress={() => setView(shiftMonth(view, 12))}
        />
      </View>

      <View>
        <View
          style={styles.week}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {weekdays.map((name) => (
            <Text
              key={name}
              numberOfLines={1}
              style={[styles.weekday, { color: colors.textMuted }]}
            >
              {name}
            </Text>
          ))}
        </View>
        {monthGrid(view.year, view.month, weekStart).map((week, row) => (
          <View key={row} style={styles.week}>
            {week.map((iso, column) => {
              if (!iso) return <View key={column} style={styles.cell} />;
              const isSelected = iso === selected;
              const isToday = iso === today;
              return (
                <View key={iso} style={styles.cell}>
                  <Pressable
                    onPress={() => onSelect(iso)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isToday
                        ? `${formatCalendarDate(iso, language)}, ${todayLabel}`
                        : formatCalendarDate(iso, language)
                    }
                    accessibilityState={{ selected: isSelected }}
                    style={[
                      styles.day,
                      isSelected && { backgroundColor: colors.primary },
                      isToday &&
                        !isSelected && { borderWidth: hairlineWidth, borderColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayLabel,
                        (isSelected || isToday) && styles.dayLabelStrong,
                        { color: isSelected ? colors.primaryText : colors.textPrimary },
                      ]}
                    >
                      {parseIsoDate(iso)!.day}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      {selected ? <Button label={clearLabel} variant="neutral" onPress={onClear} /> : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  nav: {
    width: icon.size + spacing.space2,
    height: icon.size + spacing.space2,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily,
    fontSize: typography.bodyStrong.fontSize,
    lineHeight: typography.bodyStrong.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  week: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: spacing.space1,
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.caption.fontWeight,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.space1 / 2,
  },
  // ≥ 44 dp touch target.
  day: {
    width: spacing.space10 + spacing.space1,
    height: spacing.space10 + spacing.space1,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLabel: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    fontVariant: ['tabular-nums'],
  },
  dayLabelStrong: {
    fontWeight: typography.bodyStrong.fontWeight,
  },
});

export default DatePickerSheet;
