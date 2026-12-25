import { StyleSheet, Text, useWindowDimensions } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatePickerSheet, type DatePickerSheetProps } from '@/components/DatePickerSheet';
import i18n from '@/i18n';
import { formatCalendarDate, formatMonthYear, weekdayNames } from '@/lib/dates';

// Counts the per-day `Intl` formats (one spoken label per day cell) without changing them.
jest.mock('@/lib/dates', () => {
  const actual = jest.requireActual<typeof import('@/lib/dates')>('@/lib/dates');
  return { ...actual, formatCalendarDate: jest.fn(actual.formatCalendarDate) };
});

/** The least room left between two names. */
const WEEKDAY_GAP = 2;

const formatSpy = formatCalendarDate as jest.MockedFunction<typeof formatCalendarDate>;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 390, height: 844, scale: 3, fontScale: 1.3 })),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function props(visible: boolean): DatePickerSheetProps {
  return {
    visible,
    title: 'Date',
    closeAccessibilityLabel: 'Close',
    onClose: () => undefined,
    selected: '2026-03-14',
    // A new function on every render, as the forms pass it.
    onSelect: () => undefined,
    clear: { label: 'Clear', onPress: () => undefined },
    navigationLabels: { prevMonth: 'p', nextMonth: 'n', prevYear: 'py', nextYear: 'ny' },
    todayLabel: 'today',
  };
}

const sheet = (visible: boolean) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <DatePickerSheet {...props(visible)} />
  </SafeAreaProvider>
);

describe('DatePickerSheet render cost', () => {
  let renderer: ReactTestRenderer;

  beforeEach(() => formatSpy.mockClear());
  afterEach(() => act(() => renderer.unmount()));

  it('builds no day cells while it has never been opened', () => {
    act(() => {
      renderer = create(sheet(false));
    });
    for (let i = 0; i < 5; i++) {
      act(() => renderer.update(sheet(false))); // e.g. keystrokes in the form behind it
    }
    expect(formatSpy).not.toHaveBeenCalled();
  });

  it('builds the month once on opening, and not again on form re-renders', () => {
    act(() => {
      renderer = create(sheet(false));
    });
    act(() => renderer.update(sheet(true)));
    const perMonth = formatSpy.mock.calls.length;
    expect(perMonth).toBe(31); // March: one spoken label per day

    formatSpy.mockClear();
    act(() => renderer.update(sheet(true))); // the form re-renders with a new onSelect
    act(() => renderer.update(sheet(false))); // closed again: the month stays built
    act(() => renderer.update(sheet(false)));
    expect(formatSpy).not.toHaveBeenCalled();
  });

  it('selecting a day still calls the latest onSelect', () => {
    const picked: string[] = [];
    const open = (onSelect: (iso: string) => void) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <DatePickerSheet {...props(true)} onSelect={onSelect} />
      </SafeAreaProvider>
    );
    act(() => {
      renderer = create(open(() => picked.push('first')));
    });
    act(() => renderer.update(open((iso) => picked.push(iso))));
    const day = renderer.root.find(
      (node) =>
        node.props.accessibilityRole === 'button' &&
        typeof node.props.onPress === 'function' &&
        node.props.accessibilityState?.selected === true,
    );
    act(() => day.props.onPress());
    expect(picked).toEqual(['2026-03-14']);
  });
});

// Zaki, Dec 24: the chosen day's number sat above the middle of its circle (Tajawal draws it high).
describe('the numbers in the middle of their circles', () => {
  const shifts = (selected: string) => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <SafeAreaProvider initialMetrics={metrics}>
          <DatePickerSheet {...props(true)} selected={selected} />
        </SafeAreaProvider>,
      );
    });
    const days = renderer.root
      .findAllByType(Text)
      .filter((n) => typeof n.props.children === 'number')
      .map((n) => JSON.stringify(StyleSheet.flatten(n.props.style).transform ?? null));
    act(() => renderer.unmount());
    return days;
  };

  test.each(['2026-03-04', '2026-03-14'])('%s: every day is lowered alike', (selected) => {
    const days = shifts(selected);
    expect(days).toHaveLength(31);
    // All of them, so the chosen day stays on the line of its week.
    expect(new Set(days)).toEqual(new Set([JSON.stringify([{ translateY: 15 * 1.3 * 0.16 }])]));
  });

  test('English: the phone’s own font is centred already', async () => {
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(new Set(shifts('2026-03-14'))).toEqual(new Set(['null']));
    await act(async () => void (await i18n.changeLanguage('ar')));
  });
});

// Phone report, Dec 24: at font size 1.3 the Arabic names were cut ("لخمي…").
describe('the weekday names', () => {
  /** Widths in Tajawal Medium, as a share of the font size (shaped with HarfBuzz). */
  const TAJAWAL: Record<string, number> = {
    السبت: 2.882,
    الأحد: 1.989,
    الاثنين: 2.645,
    الثلاثاء: 2.747,
    الأربعاء: 3.137,
    الخميس: 3.634,
    الجمعة: 3.102,
  };
  const names = async (language: string, width: number, fontScale: number) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 800, scale: 3, fontScale });
    await act(async () => void (await i18n.changeLanguage(language)));
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(sheet(true));
    });
    const list = weekdayNames(language, language === 'ar' ? 6 : 0);
    const found = renderer.root
      .findAllByType(Text)
      .filter((n) => list.includes(n.props.children))
      .map((n) => ({
        name: n.props.children as string,
        scaling: n.props.allowFontScaling as boolean,
        style: StyleSheet.flatten(n.props.style) as { fontSize: number; marginHorizontal: number },
      }));
    act(() => renderer.unmount());
    return found;
  };
  afterEach(async () => {
    await act(async () => void (await i18n.changeLanguage('ar')));
  });

  test.each([
    [320, 1.3],
    [360, 1],
    [360, 1.3],
    [411, 1.3],
    [360, 2],
  ])('Arabic, %d wide at %d: whole, and apart from each other', async (width, fontScale) => {
    const row = await names('ar', width, fontScale);
    expect(row.map((n) => n.name)).toEqual(Object.keys(TAJAWAL));
    const column = (width - 56) / 7;
    row.forEach(({ name, style, scaling }, i) => {
      expect(scaling).toBe(false); // the size already holds the phone's font size
      const wide = TAJAWAL[name] * style.fontSize;
      expect(wide).toBeLessThan(column - 2 * style.marginHorizontal);
      const next = row[i + 1];
      if (next) {
        const half = (wide + TAJAWAL[next.name] * next.style.fontSize) / 2;
        expect(column - half).toBeGreaterThanOrEqual(WEEKDAY_GAP);
      }
    });
    expect(new Set(row.map((n) => n.style.fontSize)).size).toBe(1);
    expect(row[0].style.fontSize).toBeGreaterThan(10);
  });

  test('the normal size is as before, and English grows in full', async () => {
    expect((await names('ar', 360, 1))[0].style).toMatchObject({ fontSize: 12, lineHeight: 16 });
    expect((await names('en', 360, 1))[0].style).toMatchObject({ fontSize: 12, lineHeight: 16 });
    expect((await names('en', 320, 1.3))[0].style.fontSize).toBeCloseTo(15.6);
  });
});

// Phone report, Dec 25: with the largest display size "ديسمبر 2026" dropped to two lines.
test('the month and its year stay on one line, smaller when they do not fit', () => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(sheet(true));
  });
  const label = renderer.root.find(
    (n) => n.type === Text && n.props.children === formatMonthYear(2026, 3, i18n.language),
  );
  expect(label.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  act(() => renderer.unmount());
});
