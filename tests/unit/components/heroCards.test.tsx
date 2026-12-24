import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { HomeHeroCard } from '@/features/home/HomeHeroCard';
import { Icon } from '@/components/Icon';
import { KhalisLettering } from '@/features/home/KhalisLettering';
import { PersonHeroCard, type PersonHeroCardProps } from '@/features/persons/PersonHeroCard';
import { colorsLight, heroCard, homeHero } from '@/theme/tokens';
import i18n from '@/i18n';

const mockScheme = jest.fn<'light' | 'dark', []>(() => 'light');
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer | null = null;

beforeAll(async () => {
  await i18n.changeLanguage('ar');
});

afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  mockScheme.mockReturnValue('light');
});

function flatStyle(node: { props: { style?: unknown } }) {
  return StyleSheet.flatten(node.props.style) as Record<string, unknown>;
}

// Owner, Dec 18: «أهلاً بيك،» grey 700, the name darker 800, 19px on one line, both themes.
test.each(['light', 'dark'] as const)(
  '%s: the greeting name is darker and heavier than the words before it',
  (scheme) => {
    mockScheme.mockReturnValue(scheme);
    act(() => {
      tree = create(<HomeHeroCard greeting="أهلاً بيك، بهاء" name="بهاء" owedToMe={1n} iOwe={0n} />);
    });
    const outer = tree!.root
      .findAllByType(Text)
      .find((n) => n.props.numberOfLines === 1 && Array.isArray(n.props.children))!;
    const inner = outer.findAllByType(Text)[1];
    expect(outer.props.children[0]).toBe('أهلاً بيك، ');
    expect(inner.props.children).toBe('بهاء');
    expect(flatStyle(outer)).toMatchObject({
      color: homeHero[scheme].greeting.lead,
      fontWeight: '700',
      fontSize: 19,
    });
    expect(outer.props.adjustsFontSizeToFit).toBe(true);
    expect(flatStyle(inner)).toMatchObject({
      color: homeHero[scheme].greeting.name,
      fontWeight: '800',
    });
  },
);

describe('HomeHeroCard & PersonHeroCard light-mode radial bloom', () => {
  test('HomeHeroCard in light mode draws the green blob, fades into the page, and colours ليك / عليك', () => {
    mockScheme.mockReturnValue('light');
    act(() => {
      tree = create(<HomeHeroCard greeting="أهلاً بيك، بهاء" owedToMe={340000n} iOwe={120000n} />);
    });
    const root = tree!.root;

    const blobs = root.findAllByType(RadialGradient);
    expect(blobs).toHaveLength(3);
    const mainStops = blobs[0].findAllByType(Stop);
    expect(mainStops[0].props.stopColor).toBe(homeHero.light.blob.received.color);
    expect(mainStops[0].props.stopOpacity).toBe(homeHero.light.blob.received.opacity);
    expect(mainStops[1].props.stopOpacity).toBe(0);
    expect(blobs[2].findAllByType(Stop)[0].props.stopColor).toBe(homeHero.light.blob.paid.color);

    const fade = root.findByType(LinearGradient).findAllByType(Stop);
    expect(fade.map((st) => st.props.stopColor)).toEqual([
      colorsLight.background,
      colorsLight.background,
    ]);
    expect(fade.map((st) => st.props.stopOpacity)).toEqual([0, 1]);

    const texts = root.findAllByType(Text);
    expect(flatStyle(texts.find((n) => n.props.children === 'أهلاً بيك، بهاء')!).color).toBe(
      homeHero.light.greeting.lead,
    );
    expect(flatStyle(texts.find((n) => n.props.children === 'ملخص حسابك')!).color).toBe(
      colorsLight.textMuted,
    );
    const owed = texts.find((n) => n.props.children === '3,400')!;
    expect(flatStyle(owed).color).toBe(homeHero.light.amount.received);
    expect(owed.props.adjustsFontSizeToFit).toBe(true);
    expect(flatStyle(texts.find((n) => n.props.children === '1,200')!).color).toBe(
      homeHero.light.amount.paid,
    );
    expect(root.findByType(Icon).props.color).toBe(homeHero.light.profile.icon);
  });

  test('HomeHeroCard settled state is grey, with no red blob', () => {
    mockScheme.mockReturnValue('light');
    act(() => {
      tree = create(<HomeHeroCard greeting="أهلاً بيك" owedToMe={0n} iOwe={0n} />);
    });
    const root = tree!.root;
    const blobs = root.findAllByType(RadialGradient);
    expect(blobs).toHaveLength(2);
    expect(blobs[0].findAllByType(Stop)[0].props.stopColor).toBe(homeHero.light.blob.settled.color);
    // Owner, Dec 19: the settled word is his own خالص calligraphy, faint - not Tajawal text.
    const lettering = root.findByType(KhalisLettering);
    expect(lettering.props.color).toBe(homeHero.light.settled.lettering);
  });

  test('PersonHeroCard in light mode uses same base, negative red bloom, 1px border, light shadow, content-sized stats, and 20,000,000,000 fit', () => {
    mockScheme.mockReturnValue('light');
    act(() => {
      tree = create(
        <PersonHeroCard
          name="أحمد علي"
          subtitle="صديق"
          notes="ملاحظة"
          balanceMinor={2000000000000n}
          status="positive"
          currencyLabel="ج.م"
          transactionCount={5}
          lastTransactionDate="2026-12-10"
        />,
      );
    });
    const root = tree!.root;

    const lg = root.findByType(LinearGradient);
    expect(lg.props.x1).toBe('0');
    expect(lg.props.y1).toBe('0');
    expect(lg.props.x2).toBe('0.6');
    expect(lg.props.y2).toBe('1');
    expect(lg.findAllByType(Stop).map((s) => s.props.stopColor)).toEqual(['#FFFFFF', '#F5F7FB']);

    const rgStops = root.findByType(RadialGradient).findAllByType(Stop);
    expect(rgStops[0].props.stopColor).toBe('#E24A42');
    expect(rgStops[0].props.stopOpacity).toBe(0.12);

    const views = root.findAllByType(View);
    expect(flatStyle(views[0])).toMatchObject({
      shadowColor: '#0B0F17',
      shadowOpacity: 0.06,
      shadowRadius: 14,
      elevation: 2,
    });
    expect(flatStyle(views[1])).toMatchObject({
      borderWidth: 1,
      borderColor: 'rgba(15, 23, 42, 0.06)',
    });

    const texts = root.findAllByType(Text);
    expect(flatStyle(texts.find((n) => n.props.children === 'أحمد علي')!).color).toBe(
      colorsLight.textPrimary,
    );
    expect(flatStyle(texts.find((n) => n.props.children === 'صديق')!).color).toBe(
      colorsLight.textMuted,
    );
    expect(flatStyle(texts.find((n) => n.props.children === 'ملاحظة')!).color).toBe(
      colorsLight.textMuted,
    );
    const amount = texts.find((n) => n.props.children === '20,000,000,000')!;
    expect(flatStyle(amount).color).toBe('#C2413A');
    expect(amount.props.adjustsFontSizeToFit).toBe(true);
    expect(flatStyle(texts.find((n) => n.props.children === 'EGP')!).color).toBe(
      colorsLight.textMuted,
    );

    for (const ic of root.findAllByType(Icon)) {
      expect(ic.props.color).toBe('#334155');
    }

    const statBoxes = views.filter(
      (v) =>
        flatStyle(v)?.backgroundColor === colorsLight.surfaceSubtle &&
        flatStyle(v)?.borderRadius === 10,
    );
    expect(statBoxes).toHaveLength(2);
    for (const box of statBoxes) {
      expect(flatStyle(box).height).toBeUndefined();
    }
  });

  test('PersonHeroCard settled state uses neutral bloom', () => {
    mockScheme.mockReturnValue('light');
    act(() => {
      tree = create(
        <PersonHeroCard
          name="سارة"
          balanceMinor={0n}
          status="settled"
          currencyLabel="ج.م"
          transactionCount={0}
        />,
      );
    });
    const root = tree!.root;
    const rgStops = root.findByType(RadialGradient).findAllByType(Stop);
    expect(rgStops[0].props.stopColor).toBe('#334155');
    expect(rgStops[0].props.stopOpacity).toBe(0.08);
    const amount = root.findAllByType(Text).find((n) => n.props.children === '0')!;
    expect(flatStyle(amount).color).toBe(colorsLight.neutral);
  });

  test('HomeHeroCard dark mode uses the dark blobs and white amounts', () => {
    mockScheme.mockReturnValue('dark');
    act(() => {
      tree = create(<HomeHeroCard greeting="أهلاً" owedToMe={100n} iOwe={0n} />);
    });
    const root = tree!.root;
    const mainStops = root.findAllByType(RadialGradient)[0].findAllByType(Stop);
    expect(mainStops[0].props.stopColor).toBe(homeHero.dark.blob.received.color);
    const owed = root.findAllByType(Text).find((n) => n.props.children === '1')!;
    expect(flatStyle(owed).color).toBe(homeHero.dark.amount.received);
  });
});

// Zaki, Dec 24: the status under the wallet, the note last (two lines until tapped), no divider.
describe('PersonHeroCard layout', () => {
  const LONG = 'ملاحظة طويلة جداً. '.repeat(60).trim();
  const STATES = [
    ['settled', 0n, 'خالص'],
    ['negative', -5000n, 'ليك فلوس'],
    ['positive', 5000n, 'عليك فلوس'],
  ] as const;
  const show = (props: Partial<PersonHeroCardProps> = {}) => {
    act(() => {
      tree = create(
        <PersonHeroCard
          name="علي"
          notes={LONG}
          balanceMinor={5000n}
          status="positive"
          currencyLabel="ج.م"
          transactionCount={2}
          lastTransactionDate="2026-12-10"
          {...props}
        />,
      );
    });
    return tree!.root;
  };
  /** What the card shows: the unseen copy that measures the note is not part of it. */
  const shown = (root: ReactTestInstance) =>
    root.findAllByType(Text).filter((n) => n.props.testID !== 'person-notes-measure');
  const strings = (root: ReactTestInstance) => shown(root).map((n) => String(n.props.children));
  /** The phone says how many lines the whole note takes. */
  const measure = (root: ReactTestInstance, lines: number) =>
    act(() =>
      root
        .findAllByType(Text)
        .find((n) => n.props.testID === 'person-notes-measure')!
        .props.onTextLayout({ nativeEvent: { lines: Array(lines).fill({}) } }),
    );
  const notePress = (root: ReactTestInstance) =>
    root
      .findAllByProps({ accessibilityLabel: LONG })
      .find((n) => typeof n.props.onPress === 'function')!;

  // Audit Dec 24, #30: a long note was cut at two lines with no way to read the rest.
  test.each([0, 2])(
    'a long note is last (%s transactions): two lines and "المزيد"; a tap opens it, another closes it',
    (count) => {
      const root = show({ transactionCount: count });
      const above = strings(root).slice(0, -1);
      measure(root, 9);
      const lines = () => shown(root).at(-2)!.props.numberOfLines;
      const tap = () => act(() => notePress(root).props.onPress());
      expect(strings(root)).toEqual([...above, LONG, 'المزيد']);
      expect(lines()).toBe(2);
      tap();
      expect(strings(root)).toEqual([...above, LONG, 'أقل']); // only the card's bottom moves
      expect(lines()).toBeUndefined();
      tap();
      expect(strings(root)).toEqual([...above, LONG, 'المزيد']);
      expect(lines()).toBe(2);
    },
  );

  test.each([1, 2])('a note of %s lines has no "المزيد" and nothing to tap', (count) => {
    const root = show();
    measure(root, count);
    expect(strings(root).at(-1)).toBe(LONG);
    expect(notePress(root).props.disabled).toBe(true);
    // The same note on a larger text size wraps further: it shows then.
    measure(root, 3);
    expect(strings(root).at(-1)).toBe('المزيد');
    expect(notePress(root).props.disabled).toBe(false);
  });

  test('English says More and Less', async () => {
    await act(async () => void (await i18n.changeLanguage('en')));
    const root = show();
    measure(root, 5);
    expect(strings(root).at(-1)).toBe('More');
    act(() => notePress(root).props.onPress());
    expect(strings(root).at(-1)).toBe('Less');
    act(() => tree?.unmount());
    tree = null;
    await i18n.changeLanguage('ar');
  });

  test('a note adds nothing above itself, so the amount stays where it was', () => {
    const withNote = strings(show());
    act(() => tree?.unmount());
    const without = strings(show({ notes: '  ' }));
    expect(withNote.slice(0, -1)).toEqual(without);
  });

  test.each(STATES)(
    '%s: "net balance" and the status share the row under the wallet, the status at its end',
    (status, balanceMinor, label) => {
      const root = show({ status, balanceMinor, subtitle: 'صاحب • +20 10 00000000' });
      const row = root.find(
        (n) => typeof n.type === 'string' && n.props.testID === 'person-hero-status',
      );
      expect(flatStyle(row)).toMatchObject({ flexDirection: 'row', alignItems: 'center' });
      expect(strings(row)).toEqual(['صافي حسابك', label]);
      // The label takes the spare width, which keeps the chip at the end edge, under the wallet.
      expect(flatStyle(shown(row)[0]).flex).toBe(1);
      const all = strings(root);
      expect(all.indexOf('صافي حسابك')).toBe(all.indexOf('صاحب • +20 10 00000000') + 1);
    },
  );

  test('"المزيد" sits at the side opposite the note', () => {
    const root = show();
    measure(root, 4);
    expect(flatStyle(shown(root).at(-1)!).alignSelf).toBe('flex-end');
  });

  test.each([
    ['light', 'settled', colorsLight.neutral],
    ['light', 'negative', heroCard.light.stateText.received],
    ['light', 'positive', heroCard.light.stateText.paid],
    ['dark', 'settled', heroCard.dark.text.secondary],
    ['dark', 'negative', heroCard.dark.stateText.received],
    ['dark', 'positive', heroCard.dark.stateText.paid],
  ] as const)('%s, %s: the badge takes its state colour', (scheme, status, color) => {
    mockScheme.mockReturnValue(scheme);
    const root = show({ status });
    const label = STATES.find(([s]) => s === status)![2];
    const badge = root.findAllByType(Text).find((n) => n.props.children === label)!;
    expect(flatStyle(badge).color).toBe(color);
  });

  test('no divider line inside the card', () => {
    for (const view of show().findAllByType(View)) {
      const { height } = flatStyle(view) ?? {};
      expect(height === undefined || Number(height) > 1).toBe(true);
    }
  });
});
