import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View, type TextStyle } from 'react-native';

import {
  formatCalendarDate,
  formatMonthYear,
  monthGrid,
  parseIsoDate,
  todayIso,
  weekdayNames,
  weekStartFor,
  type WeekStart,
} from '@/lib/dates';

import { BottomSheet } from './BottomSheet';
import { Icon, type IconName } from './Icon';
import { useCentredLabel, useCentredNumber } from './opticalCentring';
import {
  createStyles,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useColors,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Shared date picker (DESIGN.md §10 date selector, research R5, B1 = A — no dependency): a month
 * calendar inside the shared `BottomSheet`. Month/year navigation, weekday row starting Saturday
 * (ar) / Sunday (en), today ringed, the selected day filled. Names come from `Intl` in the app
 * language, not the device's. Tapping a day calls `onSelect` (the caller closes); the clear action
 * is for an optional date only, and shows only when a date is selected.
 */
export interface DatePickerSheetProps {
  visible: boolean;
  title: string;
  closeAccessibilityLabel: string;
  onClose: () => void;
  /** `YYYY-MM-DD` or `null`. */
  selected: string | null;
  onSelect: (iso: string) => void;
  /** For a date that may be empty; without it the sheet has no button. */
  clear?: { label: string; onPress: () => void };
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

/**
 * How wide two neighbouring weekday names are, on average, as a share of their font size: the
 * widest pair (الأربعاء and الخميس) measured in Tajawal Medium; for English names, a wide system
 * font. Arabic has no shorter form of them.
 */
const WEEKDAY_EM = { ar: 3.4, other: 2.2 };
const WEEKDAY_GAP = 2;

/**
 * The weekday row's text: grows with the phone's font size up to what seven columns can hold, all
 * seven names at one size. Past that they were cut (`لخمي…` at 1.3, phone report Dec 24).
 */
function useWeekdayText(): TextStyle {
  const { isArabic, typography } = useLanguageTokens();
  const { fontSize, lineHeight } = typography.caption;
  const { width, fontScale } = useWindowDimensions();
  const column = (width - 2 * (spacing.space4 + spacing.space3)) / 7;
  const fits = (column - WEEKDAY_GAP) / (isArabic ? WEEKDAY_EM.ar : WEEKDAY_EM.other);
  const size = Math.min(fontSize * fontScale, fits);
  return { fontSize: size, lineHeight: (lineHeight * size) / fontSize };
}

function NavButton({
  icon: iconName,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={spacing.space2}
      style={[styles.nav, { backgroundColor: colors.surfaceSubtle }]}
    >
      <Icon name={iconName} size={icon.size - spacing.space2} color={colors.textSecondary} />
    </Pressable>
  );
}

/**
 * The day cells of one month: up to 42 cells, each with a spoken full date (an `Intl` format per
 * day). Memoized, so a re-render of the form behind the sheet does not rebuild it; it changes only
 * with the month, the selection, today, the language or the color scheme (`useColors`).
 */
const MonthGrid = memo(function MonthGrid({
  year,
  month,
  weekStart,
  selected,
  today,
  language,
  todayLabel,
  onSelect,
}: {
  year: number;
  month: number;
  weekStart: WeekStart;
  selected: string | null;
  today: string;
  language: string;
  todayLabel: string;
  onSelect: (iso: string) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  // Every day, not only the one in a circle: a week's numbers stay on one line.
  const centred = useCentredNumber(useLanguageTokens().typography.body.fontSize);
  return monthGrid(year, month, weekStart).map((week, row) => (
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
                  centred,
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
  ));
});

export function DatePickerSheet({
  visible,
  title,
  closeAccessibilityLabel,
  onClose,
  selected,
  onSelect,
  clear,
  navigationLabels,
  todayLabel,
}: DatePickerSheetProps) {
  const styles = useStyles();
  const centredMonth = useCentredLabel(useLanguageTokens().typography.bodyStrong.fontSize);
  const colors = useColors();
  const { i18n } = useTranslation();
  const language = i18n.language;
  const rtl = i18n.dir() === 'rtl';

  // Each opening starts on the selected date's month, or today's (state reset on open).
  const [view, setView] = useState(() => initialMonth(selected));
  const [wasVisible, setWasVisible] = useState(visible);
  // The forms render this sheet closed on every keystroke: nothing inside it is built before
  // the first opening. Once opened it stays built, so the slide-out still shows the month.
  const [opened, setOpened] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setView(initialMonth(selected));
      setOpened(true);
    }
  }

  // A new `onSelect` each parent render would defeat `MonthGrid`'s memo: the grid gets a stable
  // handler that calls the latest one.
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });
  const select = useCallback((iso: string) => onSelectRef.current(iso), []);

  const weekStart = weekStartFor(language);
  const today = todayIso();
  // Cached per language: no Intl formatter is built on a render (slow on Hermes).
  const monthLabel = formatMonthYear(view.year, view.month, language);
  const weekdays = weekdayNames(language, weekStart);
  const weekdayText = useWeekdayText();

  // "Previous" points to the start edge: right in RTL.
  const [prev, next, prevYear, nextYear]: IconName[] = rtl
    ? ['chevronRight', 'chevronLeft', 'chevronsRight', 'chevronsLeft']
    : ['chevronLeft', 'chevronRight', 'chevronsLeft', 'chevronsRight'];

  return (
    <BottomSheet
      visible={visible}
      title={title}
      closeAccessibilityLabel={closeAccessibilityLabel}
      onClose={onClose}
      secondaryAction={opened && selected ? clear : undefined}
    >
      {opened ? (
        <View style={styles.calendar}>
          <View style={styles.header}>
            <NavButton
              icon={prevYear}
              label={navigationLabels.prevYear}
              onPress={() => setView(shiftMonth(view, -12))}
            />
            <NavButton
              icon={prev}
              label={navigationLabels.prevMonth}
              onPress={() => setView(shiftMonth(view, -1))}
            />
            <Text
              accessibilityRole="header"
              // One line: with the phone's largest display size the longer months are a little
              // smaller instead of dropping the year under them (phone report, Dec 25).
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              style={[styles.monthLabel, centredMonth, { color: colors.textPrimary }]}
            >
              {monthLabel}
            </Text>
            <NavButton
              icon={next}
              label={navigationLabels.nextMonth}
              onPress={() => setView(shiftMonth(view, 1))}
            />
            <NavButton
              icon={nextYear}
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
                  allowFontScaling={false}
                  style={[styles.weekday, weekdayText, { color: colors.textMuted }]}
                >
                  {name}
                </Text>
              ))}
            </View>
            <MonthGrid
              year={view.year}
              month={view.month}
              weekStart={weekStart}
              selected={selected}
              today={today}
              language={language}
              todayLabel={todayLabel}
              onSelect={select}
            />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  // The card adds no padding: the calendar keeps the spacing the sheet body used to give it.
  calendar: {
    padding: spacing.space3,
    gap: spacing.space5,
  },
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    lineHeight: t.typography.bodyStrong.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  week: {
    flexDirection: 'row',
  },
  // Wider than its column on both sides: a long name may use the room its shorter neighbours leave.
  weekday: {
    flex: 1,
    marginHorizontal: -spacing.space1,
    textAlign: 'center',
    paddingVertical: spacing.space1,
    fontFamily: t.fontFamily,
    fontWeight: t.typography.caption.fontWeight,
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    fontVariant: ['tabular-nums'],
  },
  dayLabelStrong: {
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
