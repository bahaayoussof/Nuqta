// <Icon> is the single icon entry point (spec 009): the registry holds exactly the 50 names the
// app uses (unused names were removed in the 2026-12 cleanup), Bold exists only for the five tab
// icons, and every render gets stroke 1.75 plus the caller's colour and size. Solar is stubbed by tests/mocks/solar{Broken,Bold}.js.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Icon, iconRegistry } from '@/components/Icon';

const NAMES = [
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
  // The step's done dot and the "Backup is on" mark (1.2.0, Zaki Dec 29).
  'checkWhole',
  'chevronDown', // the import review's group choice (Zaki's drawing, Dec 25)
  'chevronLeft',
  'chevronRight',
  'chevronsLeft',
  'chevronsRight',
  'diamond',
  'gift',
  'handShake',
  'home',
  'info',
  'notebook',
  'confetti',
  'pen',
  'phone',
  'bill',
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
  'cloudCheck',
  'cloud',
  'cloudOff',
  'palette',
  'language',
  'backup',
  'restore',
  'shield',
  'support',
  'gallery',
  'copy',
  'plus',
  'userPlus',
  'billPlus',
  'refresh',
  // Export result sheets (Zaki, Dec 25, look 2).
  'fileSheet',
  'share',
  'folder',
  'checkCircle',
  'dangerCircle',
  // Settings → Your data (Zaki, Dec 25, look B).
  'import',
  'export',
  // About's contact button (Zaki, Dec 25).
  'letter',
  'copyright',
  'cloudDownload',
  // Settings' notifications row (1.2.0, Zaki Dec 26).
  'bell',
];

const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r.toJSON() as { type: string; props: Record<string, unknown> };
};

test('registry holds exactly the 64 approved names, each with a Broken drawing', () => {
  expect(Object.keys(iconRegistry).sort()).toEqual([...NAMES].sort());
  expect(NAMES).toHaveLength(64);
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
