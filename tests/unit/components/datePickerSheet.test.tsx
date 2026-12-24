import { Dimensions, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatePickerSheet, type DatePickerSheetProps } from '@/components/DatePickerSheet';
import i18n from '@/i18n';
import { formatCalendarDate } from '@/lib/dates';

// Counts the per-day `Intl` formats (one spoken label per day cell) without changing them.
jest.mock('@/lib/dates', () => {
  const actual = jest.requireActual<typeof import('@/lib/dates')>('@/lib/dates');
  return { ...actual, formatCalendarDate: jest.fn(actual.formatCalendarDate) };
});

const formatSpy = formatCalendarDate as jest.MockedFunction<typeof formatCalendarDate>;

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
    const { fontScale } = Dimensions.get('window');
    expect(new Set(days)).toEqual(
      new Set([JSON.stringify([{ translateY: 15 * fontScale * 0.16 }])]),
    );
  });

  test('English: the phone’s own font is centred already', async () => {
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(new Set(shifts('2026-03-14'))).toEqual(new Set(['null']));
    await act(async () => void (await i18n.changeLanguage('ar')));
  });
});
