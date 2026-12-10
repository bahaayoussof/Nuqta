import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatePickerSheet, type DatePickerSheetProps } from '@/design-system/DatePickerSheet';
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
    clearLabel: 'Clear',
    onClear: () => undefined,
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
