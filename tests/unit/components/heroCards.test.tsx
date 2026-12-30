import { StyleSheet, Text, View } from 'react-native';
import Svg, { LinearGradient, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { HeroBlobs } from '@/components/BalanceHero';
import { FillSvg } from '@/components/FillSvg';
import { HomeHeroCard } from '@/features/home/HomeHeroCard';
import { Icon } from '@/components/Icon';
import { KhalisLettering } from '@/components/KhalisLettering';
import { gradientAcross, HeroBackground } from '@/components/HeroBackground';
import { OccasionHeroCard } from '@/features/occasions/OccasionHeroCard';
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

test("Home's tour target holds the summary title with both sides", () => {
  const summaryRef = { current: null };
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <HomeHeroCard
        greeting="أهلاً بيك"
        owedToMe={340000n}
        iOwe={120000n}
        summaryRef={summaryRef}
      />,
    );
  });
  const [target] = tree.root.findAll((n) => n.props.ref === summaryRef);
  const words = target.findAllByType(Text).map((n) => n.props.children);
  expect(words).toEqual(expect.arrayContaining(['ملخص حسابك', 'ليك فلوس', 'عليك فلوس']));
  act(() => tree.unmount());
});

describe('HomeHeroCard colours', () => {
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

    // The blobs' own fade: the avatar has a gradient too.
    const fade = root.findByType(HeroBlobs).findByType(LinearGradient).findAllByType(Stop);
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
      homeHero.light.text.secondary,
    );
    const owed = texts.find((n) => n.props.children === '3,400')!;
    expect(flatStyle(owed).color).toBe(homeHero.light.amount.received);
    expect(owed.props.adjustsFontSizeToFit).toBe(true);
    expect(flatStyle(texts.find((n) => n.props.children === '1,200')!).color).toBe(
      homeHero.light.amount.paid,
    );
    expect(root.findByType(Icon).props.color).toBe(colorsLight.textSecondary);
  });

  // Zaki, Dec 29: the settled header sits on the card the add forms have at their top.
  test.each(['light', 'dark'] as const)(
    'HomeHeroCard settled, %s: on the forms’ card with round bottom corners, and no blobs',
    (scheme) => {
      mockScheme.mockReturnValue(scheme);
      act(() => {
        tree = create(<HomeHeroCard greeting="أهلاً بيك" owedToMe={0n} iOwe={0n} />);
      });
      const root = tree!.root;
      expect(root.findAllByType(HeroBackground)).toHaveLength(1);
      expect(root.findAllByType(HeroBlobs)).toHaveLength(0);
      const card = root.findAll((n) => n.type === View && n.props.testID === 'home-hero')[0];
      expect(flatStyle(card)).toMatchObject({
        borderBottomLeftRadius: 32,
        borderBottomRightRadius: 32,
        overflow: 'hidden',
      });
      expect(flatStyle(card.parent!.parent!).boxShadow).toContain('rgba');
      // The gradient is drawn over the card's own size.
      act(() => card.props.onLayout({ nativeEvent: { layout: { width: 360, height: 300 } } }));
      expect(root.findByType(HeroBackground).props).toEqual({ width: 360, height: 300 });
      // Owner, Dec 19: the settled word is his own خالص calligraphy, faint - not Tajawal text.
      const lettering = root.findByType(KhalisLettering);
      expect(lettering.props.color).toBe(homeHero[scheme].settled.lettering);
    },
  );

  test('HomeHeroCard with amounts, or loading, keeps the blobs and has no card', () => {
    for (const props of [
      { owedToMe: 100n, iOwe: 0n },
      { owedToMe: 0n, iOwe: 0n, loading: true },
    ]) {
      act(() => {
        tree = create(<HomeHeroCard greeting="أهلاً بيك" {...props} />);
      });
      expect(tree!.root.findAllByType(HeroBlobs)).toHaveLength(1);
      expect(tree!.root.findAllByType(HeroBackground)).toHaveLength(0);
      act(() => tree!.unmount());
    }
    tree = null;
  });

  test('HomeHeroCard dark mode uses the dark blobs and its own green and red', () => {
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

// Zaki, Dec 24: Home's look on the person's card: ليك at the start side, عليك below it at the end
// side, no net balance; Home's خالص, smaller, when they are equal; the note last.
describe('PersonHeroCard', () => {
  const LONG = 'ملاحظة طويلة جداً. '.repeat(60).trim();
  const BOTH = { paidMinor: 1200000n, receivedMinor: 6200000n };
  const show = (props: Partial<PersonHeroCardProps> = {}) => {
    act(() => {
      tree = create(
        <PersonHeroCard name="علي" notes={LONG} totals={BOTH} currencyLabel="ج.م" {...props} />,
      );
    });
    return tree!.root;
  };
  /** What the card shows: the unseen copy that measures the note is not part of it. */
  const shown = (root: ReactTestInstance) =>
    root.findAllByType(Text).filter((n) => n.props.testID !== 'hero-note-measure');
  const strings = (root: ReactTestInstance) => shown(root).map((n) => String(n.props.children));
  /** The phone says how many lines the whole note takes. */
  const measure = (root: ReactTestInstance, lines: number) =>
    act(() =>
      root
        .findAllByType(Text)
        .find((n) => n.props.testID === 'hero-note-measure')!
        .props.onTextLayout({ nativeEvent: { lines: Array(lines).fill({}) } }),
    );
  const notePress = (root: ReactTestInstance) =>
    root
      .findAllByProps({ accessibilityLabel: LONG })
      .find((n) => typeof n.props.onPress === 'function')!;
  const spoken = (root: ReactTestInstance) =>
    root
      .findAll((n) => typeof n.type === 'string' && n.props.accessible === true)
      .map((n) => n.props.accessibilityLabel)
      .filter((l) => /ليك|You|Owed|خالص|Settled/.test(l ?? ''));

  test('shows what was paid as ليك and what was received as عليك, and no net balance', () => {
    const root = show({ subtitle: 'صاحب', notes: null });
    expect(strings(root)).toEqual(['علي', 'صاحب', 'ليك فلوس', '12,000', 'عليك فلوس', '62,000']);
    expect(spoken(root)).toEqual(['ليك فلوس, 12,000 ج.م', 'عليك فلوس, 62,000 ج.م']);
    // Nothing to open from here: no button, so a screen reader does not offer one.
    expect(root.findAllByProps({ accessibilityRole: 'button' })).toHaveLength(0);
  });

  test('ليك sits at the start side and عليك at the end side', () => {
    const root = show();
    const side = (label: string) =>
      flatStyle(
        root.find(
          (n) => typeof n.type === 'string' && String(n.props.accessibilityLabel).startsWith(label),
        ),
      );
    expect(side('ليك').alignSelf).toBe('flex-start');
    expect(side('عليك').alignSelf).toBe('flex-end');
  });

  test.each(['light', 'dark'] as const)('%s: the colours and blobs are Home’s', (scheme) => {
    mockScheme.mockReturnValue(scheme);
    const root = show();
    const home = homeHero[scheme];
    expect(
      root
        .findAllByType(RadialGradient)
        .map((g) => g.findAllByType(Stop)[0].props.stopColor as string),
    ).toEqual([home.blob.received.color, home.blob.warm.color, home.blob.paid.color]);
    // They fade into the card, not into the page.
    const fade = root.findByType(LinearGradient).findAllByType(Stop);
    expect(fade.map((st) => st.props.stopColor)).toEqual(Array(2).fill(heroCard[scheme].base));
    const color = (text: string) =>
      flatStyle(shown(root).find((n) => n.props.children === text)!).color;
    expect(color('12,000')).toBe(home.amount.received);
    expect(color('62,000')).toBe(home.amount.paid);
    expect(color('ليك فلوس')).toBe(home.text.secondary);
  });

  test('one side at zero still shows both sides, as at Home', () => {
    const root = show({ totals: { paidMinor: 0n, receivedMinor: 5000n }, notes: null });
    expect(strings(root)).toEqual(['علي', 'ليك فلوس', '0', 'عليك فلوس', '50']);
    const zero = shown(root).find((n) => n.props.children === '0')!;
    expect(flatStyle(zero).color).toBe(homeHero.light.amount.zero);
  });

  test('a very big amount shrinks to stay on one line', () => {
    const root = show({ totals: { paidMinor: 1n, receivedMinor: 2000000000000n } });
    const amount = shown(root).find((n) => n.props.children === '20,000,000,000')!;
    expect(amount.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
    expect(flatStyle(amount).maxWidth).toBe('100%');
  });

  test.each([
    ['equal totals', 500000n],
    ['no transactions', 0n],
  ])('%s: Home’s خالص, smaller, over grey', (_name, minor) => {
    act(() => {
      tree = create(<HomeHeroCard greeting="أهلاً" owedToMe={0n} iOwe={0n} />);
    });
    const homeWidth = tree!.root.findByType(KhalisLettering).props.width;
    act(() => tree?.unmount());
    const root = show({ totals: { paidMinor: minor, receivedMinor: minor }, notes: null });
    expect(strings(root)).toEqual(['علي', 'مفيش فلوس بينكم']);
    expect(spoken(root)).toEqual(['خالص']);
    const lettering = root.findByType(KhalisLettering).props;
    expect(lettering.color).toBe(homeHero.light.settled.lettering);
    // Home draws the word at 72% of its full size, the person's card at 60%.
    expect(lettering.width).toBeCloseTo((homeWidth / 0.72) * 0.6);
    const blobs = root.findAllByType(RadialGradient);
    expect(blobs).toHaveLength(2);
    expect(blobs[0].findAllByType(Stop)[0].props.stopColor).toBe(homeHero.light.blob.settled.color);
  });

  test('totals not known: the person and the note, and no amount or خالص at all', () => {
    const root = show({ totals: null });
    expect(strings(root)).toEqual(['علي', LONG]);
    expect(spoken(root)).toEqual([]);
  });

  // Audit Dec 24, #30: a long note was cut at two lines with no way to read the rest.
  test('a long note is last: two lines and "المزيد"; a tap opens it, another closes it', () => {
    const root = show();
    const above = strings(root).slice(0, -1);
    measure(root, 9);
    const lines = () => shown(root).at(-2)!.props.numberOfLines;
    const tap = () => act(() => notePress(root).props.onPress());
    expect(strings(root)).toEqual([...above, LONG, 'المزيد']);
    expect(lines()).toBe(2);
    // At the side opposite the text.
    expect(flatStyle(shown(root).at(-1)!).alignSelf).toBe('flex-end');
    tap();
    expect(strings(root)).toEqual([...above, LONG, 'أقل']); // only the card's bottom moves
    expect(lines()).toBeUndefined();
    tap();
    expect(strings(root)).toEqual([...above, LONG, 'المزيد']);
    expect(lines()).toBe(2);
  });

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

  test('English: the labels, More and Less, and the settled word at the same smaller size', async () => {
    await act(async () => void (await i18n.changeLanguage('en')));
    try {
      const root = show();
      measure(root, 5);
      expect(spoken(root)).toEqual(['Owed to you, 12,000 ج.م', 'You owe, 62,000 ج.م']);
      expect(strings(root).at(-1)).toBe('More');
      act(() => notePress(root).props.onPress());
      expect(strings(root).at(-1)).toBe('Less');
      act(() => tree?.unmount());
      const settled = show({ totals: { paidMinor: 1n, receivedMinor: 1n }, notes: null });
      expect(settled.findByType(SvgText).props.children).toBe('Settled');
      expect(settled.findByType(SvgText).props.fontSize).toBeCloseTo(76 * 0.6);
      expect(strings(settled)).toEqual(['علي', 'Nothing owed between you']);
    } finally {
      act(() => tree?.unmount());
      tree = null;
      await i18n.changeLanguage('ar');
    }
  });

  // Zaki's screenshot, Dec 24: an Arabic note in the English app sat on the left.
  test.each([
    ['ar', LONG, 'rtl'],
    ['ar', 'Met at work. '.repeat(30).trim(), 'ltr'],
    ['ar', '2015 - 500', 'rtl'],
    ['en', LONG, 'rtl'],
    ['en', 'Met at work. '.repeat(30).trim(), 'ltr'],
    ['en', '2015 - 500', 'ltr'],
  ])('%s app, "%.12s": the note block runs %s, closed and open', async (language, note, side) => {
    await act(async () => void (await i18n.changeLanguage(language)));
    try {
      const root = show({ notes: note });
      measure(root, 6);
      const row = () =>
        root.find((n) => typeof n.type === 'string' && n.props.accessibilityLabel === note);
      expect(flatStyle(row())).toMatchObject({ flexDirection: 'row', direction: side });
      // The icon, the text and "More" are all inside it, so they take their sides from it.
      expect(row().findAllByType(Icon)).toHaveLength(1);
      expect(strings(row())).toHaveLength(2);
      act(() =>
        root
          .findAllByProps({ accessibilityLabel: note })
          .find((n) => typeof n.props.onPress === 'function')!
          .props.onPress(),
      );
      expect(flatStyle(row()).direction).toBe(side);
    } finally {
      act(() => tree?.unmount());
      tree = null;
      await i18n.changeLanguage('ar');
    }
  });

  test.each(['light', 'dark'] as const)('%s: "المزيد" is the note’s grey, heavier', (scheme) => {
    mockScheme.mockReturnValue(scheme);
    const root = show();
    measure(root, 4);
    const [note, more] = shown(root).slice(-2).map(flatStyle);
    expect(more.color).toBe(note.color);
    expect(more.color).not.toBe(heroCard[scheme].text.primary);
    expect(more.fontWeight).toBe('500');
  });

  test('a note adds nothing above itself, so the amounts stay where they were', () => {
    const withNote = strings(show());
    act(() => tree?.unmount());
    const without = strings(show({ notes: '  ' }));
    expect(withNote.slice(0, -1)).toEqual(without);
  });
});

// Zaki, Dec 24: the occasion's note is the last thing in its hero card, the person's note block.
describe('OccasionHeroCard note', () => {
  const NOTE = 'القاعة عند الكوبري، والمعازيم من الساعة سبعة. '.repeat(8).trim();
  const show = (notes: string | null, totalMinor: bigint | null = 75000n) => {
    act(() => {
      tree = create(
        <OccasionHeroCard
          title="فرح أحمد"
          subtitle="فرح"
          type="wedding"
          notes={notes}
          totalMinor={totalMinor}
          currencyLabel="ج.م"
        />,
      );
    });
    return tree!.root;
  };
  const strings = (root: ReactTestInstance) =>
    root
      .findAllByType(Text)
      .filter((n) => n.props.testID !== 'hero-note-measure')
      .map((n) => String(n.props.children));

  test.each([75000n, 0n, null])(
    'last in the card (total %s), two lines, opens and closes',
    (total) => {
      const without = strings(show(null, total));
      act(() => tree?.unmount());
      const root = show(NOTE, total);
      expect(strings(root)).toEqual([...without, NOTE]); // nothing above it changes
      act(() =>
        root
          .findAllByType(Text)
          .find((n) => n.props.testID === 'hero-note-measure')!
          .props.onTextLayout({ nativeEvent: { lines: Array(5).fill({}) } }),
      );
      expect(strings(root)).toEqual([...without, NOTE, 'المزيد']);
      const press = root
        .findAllByProps({ accessibilityLabel: NOTE })
        .find((n) => typeof n.props.onPress === 'function')!;
      act(() => press.props.onPress());
      expect(strings(root)).toEqual([...without, NOTE, 'أقل']);
    },
  );

  // Zaki's screenshot, Dec 24: with the note open, the card's lower part had no background.
  test.each(['light', 'dark'] as const)(
    '%s: the background follows the card’s height',
    (scheme) => {
      mockScheme.mockReturnValue(scheme);
      const root = show(NOTE);
      const fill = root.findByType(FillSvg);
      const resize = (height: number) =>
        act(() =>
          fill
            .find((n) => typeof n.props.onLayout === 'function')
            .props.onLayout({ nativeEvent: { layout: { width: 390, height } } }),
        );
      const svg = () => {
        const { width, height } = fill.findByType(Svg).props;
        return { width, height };
      };
      const gradient = () => ({ ...root.findByType(LinearGradient).props, children: null });
      resize(290);
      expect(svg()).toEqual({ width: 390, height: 290 });
      const closed = gradient();
      resize(420); // opened
      expect(svg()).toEqual({ width: 390, height: 420 });
      expect(gradient()).toEqual(closed); // the part above the note keeps its colours
      resize(290); // closed again
      expect(svg()).toEqual({ width: 390, height: 290 });
      // Whatever is not drawn yet has the card's colour, never the page's.
      const card = root
        .findAllByType(View)
        .map(flatStyle)
        .find((st) => st?.overflow === 'hidden' && st.borderBottomLeftRadius === 32)!;
      const last = root.findByType(LinearGradient).findAllByType(Stop).at(-1)!;
      expect(card.backgroundColor).toBe(last.props.stopColor);
    },
  );

  test('the gradient across the card without its note is the one it always had', () => {
    const [w, h] = [390, 260];
    const { x1, y1, x2, y2 } = gradientAcross(w, h);
    const now = (x: number, y: number) =>
      ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2);
    const [dx, dy] = [0.687 - 0.313, 0.964 - 0.036];
    const before = (x: number, y: number) =>
      ((x / w - 0.313) * dx + (y / h - 0.036) * dy) / (dx * dx + dy * dy);
    for (const [x, y] of [
      [0, 0],
      [w, 0],
      [0, h],
      [w, h],
      [100, 77],
    ])
      expect(now(x, y)).toBeCloseTo(before(x, y));
  });

  // Zaki, Dec 24: the occasion's total and nothing else, at the start side; no boxes.
  test('the name, the type and date, then one total with its currency', () => {
    expect(strings(show(null, 123456700n))).toEqual([
      'فرح أحمد',
      'فرح',
      'إجمالي المناسبة',
      '1,234,567',
      'ج.م',
    ]);
    const root = tree!.root;
    const total = root.findAllByType(Text).find((n) => n.props.children === '1,234,567')!;
    // A big number gives way to the card's width and its currency, never cut.
    expect(total.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
    expect(flatStyle(total).flexShrink).toBe(1);
    expect(
      root.findAllByType(View).filter((n) => {
        return n.props.accessibilityLabel === 'إجمالي المناسبة, 1,234,567 ج.م';
      }),
    ).toHaveLength(1);
  });

  test('transactions not read: no total at all, never a zero', () => {
    expect(strings(show(null, null))).toEqual(['فرح أحمد', 'فرح']);
  });

  test('no note, or only spaces: nothing extra', () => {
    expect(show('  ').findAllByProps({ testID: 'hero-note-measure' })).toHaveLength(0);
  });

  test.each(['light', 'dark'] as const)(
    '%s: the same colours and spacing as a person’s',
    (scheme) => {
      mockScheme.mockReturnValue(scheme);
      const look = (root: ReactTestInstance) => {
        const row = root.find(
          (n) => typeof n.type === 'string' && n.props.accessibilityLabel === NOTE,
        );
        const { gap, direction } = flatStyle(row);
        return [gap, direction, row.findAllByType(Text).map(flatStyle), row.findByType(Icon).props];
      };
      const occasion = look(show(NOTE));
      act(() => tree?.unmount());
      act(() => {
        tree = create(<PersonHeroCard name="علي" notes={NOTE} totals={null} currencyLabel="ج.م" />);
      });
      expect(occasion).toEqual(look(tree!.root));
    },
  );

  test('an Arabic note keeps its side in the English app', async () => {
    await act(async () => void (await i18n.changeLanguage('en')));
    try {
      const row = show(NOTE).find(
        (n) => typeof n.type === 'string' && n.props.accessibilityLabel === NOTE,
      );
      expect(flatStyle(row).direction).toBe('rtl');
    } finally {
      act(() => tree?.unmount());
      tree = null;
      await i18n.changeLanguage('ar');
    }
  });
});
