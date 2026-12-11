// <Icon> is the single icon entry point (spec 009): the registry holds exactly the 55 approved
// names (41 from 009 + 12 from 010 + eye/eyeClosed from 012), Bold exists only for the five tab icons, and every render
// gets stroke 1.75 plus the caller's colour and size. Solar is stubbed by tests/mocks/solar{Broken,Bold}.js.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Icon, iconRegistry } from '@/design-system/Icon';

const NAMES = [
  'add',
  'alert',
  'arrowDown',
  'arrowUp',
  'arrowLeft',
  'arrowRight',
  'userHeart',
  'book',
  'cake',
  'calendar',
  'calendarMark',
  'check',
  'chevronLeft',
  'chevronRight',
  'chevronsLeft',
  'chevronsRight',
  'clock',
  'cloudOff',
  'diamond',
  'gift',
  'handShake',
  'home',
  'info',
  'login',
  'notebook',
  'confetti',
  'pen',
  'phone',
  'bill',
  'refresh',
  'search',
  'settings',
  'filter',
  'note',
  'tag',
  'user',
  'userAdd',
  'account',
  'users',
  'wallet',
  'close',
  'palette',
  'cloudCheck',
  'language',
  'backup',
  'restore',
  'download',
  'shield',
  'trash',
  'support',
  'plus',
  'userPlus',
  'billPlus',
  'eye',
  'eyeClosed',
];

const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r.toJSON() as { type: string; props: Record<string, unknown> };
};

test('registry holds exactly the 55 approved names, each with a Broken drawing', () => {
  expect(Object.keys(iconRegistry).sort()).toEqual([...NAMES].sort());
  expect(NAMES).toHaveLength(55);
  for (const entry of Object.values(iconRegistry)) expect(entry.broken).toBeTruthy();
});

test('Bold exists only for the five tab icons', () => {
  const withBold = Object.entries(iconRegistry)
    .filter(([, e]) => 'bold' in e)
    .map(([n]) => n)
    .sort();
  expect(withBold).toEqual(['bill', 'confetti', 'home', 'settings', 'users']);
});

test('renders Broken by default with stroke 1.75, the colour and size 24', () => {
  const out = render(<Icon name="home" color="#123456" />);
  expect(out.type).toBe('broken/HomeIcon');
  expect(out.props).toEqual({ strokeWidth: 1.75, color: '#123456', size: 24 });
});

test('variant="bold" renders the Bold drawing; size is passed through', () => {
  const out = render(<Icon name="home" color="#000" variant="bold" size={20} />);
  expect(out.type).toBe('bold/HomeIcon');
  expect(out.props).toEqual({ strokeWidth: 1.75, color: '#000', size: 20 });
});

test('type guards', () => {
  // @ts-expect-error Bold is typed only for the five tab names.
  void (<Icon name="add" color="#000" variant="bold" />);
  // @ts-expect-error Unknown names are rejected.
  void (<Icon name="baby" color="#000" />);
});
