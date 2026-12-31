/**
 * Typed design tokens — nuqta design system.
 *
 * Source of truth order (per specs/DESIGN.md §2 and specs/design-system.md):
 *   1. Approved Component Showcase (canonical Stitch project `No2oot-Tracker`,
 *      projects/12012389103018665898 — its designTheme.designMd)
 *   2. specs/DESIGN.md
 *   3. Approved product screens
 *   4. Feature specs
 *
 * Where the Component Showcase conflicted with a rule DESIGN.md locks explicitly, the locked
 * DESIGN.md rule wins (approved resolution, 2026-09-16):
 *   - Badge radius is locked at 4px (DESIGN.md §7/§12) — Stitch's prose "Shapes" section lists
 *     radius-sm=8px for badges; that value is NOT used here. Stitch's own `rounded.sm` YAML value
 *     (0.25rem = 4px) agrees with the locked rule, so the base radius scale below follows the
 *     `rounded` YAML block, not the conflicting "Shapes" prose.
 *   - Button variants are DESIGN.md's `primary | secondary | neutral | destructive-outline`
 *     (§11), not Stitch's prose set (`primary | secondary | ghost | destructive`). `ghost` is not
 *     reused as `neutral`. The filled `destructive` variant is used only by the Person Details
 *     delete sheet (owner request, 2026-12-17), its single confirm button.
 *   - TextInput has no permanent visible border by default (DESIGN.md §6/§10); Stitch's prose
 *     description of MoneyInput/FormSelector as "bordered by border-default" is not applied to the
 *     shared TextInput primitive.
 *
 * No numeric value below is invented — every value traces to DESIGN.md or the Component
 * Showcase's designMd, except where a comment says otherwise (documented gaps, not filled with
 * invented numbers).
 */

import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import {
  StyleSheet,
  useColorScheme,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

// `createStyles` reads the live language, so i18next must be started wherever tokens are used.
import '@/i18n';

import { colorsDark, colorsLight, type ColorRole } from './palette';

export { colorsDark, colorsLight, type ColorRole };

// ---------------------------------------------------------------------------
// Spacing (Component Showcase designMd §spacing — exact values, base-4 rhythm per DESIGN.md §6)
// ---------------------------------------------------------------------------

export const spacing = {
  gutter: 16,
  margin: 16,
  space1: 4,
  space2: 8,
  space3: 12,
  space4: 16,
  space5: 20,
  space6: 24,
  space8: 32,
  space10: 40,
} as const;

// ---------------------------------------------------------------------------
// Typography (Component Showcase designMd §typography — exact values)
// ---------------------------------------------------------------------------

// The "600" weight is 500 in Arabic (Tajawal Medium) and 600 in English (unchanged since 009).
function makeTypography(weight600: '500' | '600') {
  return {
    display: { fontSize: 36, fontWeight: '700', lineHeight: 46, letterSpacing: -0.5 },
    displayMobile: { fontSize: 30, fontWeight: '700', lineHeight: 38, letterSpacing: -0.5 },
    title: { fontSize: 20, fontWeight: '500', lineHeight: 30 },
    headline: { fontSize: 17, fontWeight: weight600, lineHeight: 24 },
    body: { fontSize: 15, fontWeight: '400', lineHeight: 22 },
    bodyStrong: { fontSize: 15, fontWeight: weight600, lineHeight: 22 },
    secondary: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
    // 12 is the smallest text in the app (audit Dec 24, #30).
    caption: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
    amountLarge: { fontSize: 32, fontWeight: '700', lineHeight: 40, letterSpacing: -0.5 },
    amountMedium: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
    amountSmall: { fontSize: 15, fontWeight: weight600, lineHeight: 20 },
  } as const;
}

type Typography = ReturnType<typeof makeTypography>;

// ---------------------------------------------------------------------------
// Per-language styles (011 research R5)
// ---------------------------------------------------------------------------
// Font and the "600" weights follow the live app language. Every style sheet that uses them is
// built through `createStyles`, which keeps one sheet per language per call site.
//
// Tajawal is the Arabic UI font (DESIGN.md §8, approved 2026-10-21). Registered natively by the
// `expo-font` config plugin (app.json) as one family; the `fontWeight` tokens above pick the face:
// 400 Regular, 500 Medium, 600 and 700 Bold (Tajawal has no SemiBold; 600 takes the nearer heavier
// face, as in CSS). Applied only to the Arabic UI — Tajawal also carries Latin glyphs, and English
// keeps the system font.

// ---------------------------------------------------------------------------
// Lowering Arabic words
// ---------------------------------------------------------------------------
// Tajawal draws its letters and digits above the middle of their line; the system font (English)
// is centred. Every amount the app brings Arabic words or their icon down by is here (Zaki,
// Dec 31). `...Lift` is a share of `tajawalLiftEm`, `...Em` a share of the font size.

export const arabicDrop = {
  /** How far above the middle Tajawal draws, as a share of the font size (010 T016). */
  tajawalLiftEm: 0.16,
  /** A number in a circle or a box: all the way down. */
  numberLift: 1,
  /** A form hero's title, its tall letters onto its icon's middle (Zaki, Dec 31). */
  heroTitleLift: 1.2,
  /** Words in a chip, a badge or a segment, or beside an icon (Zaki, Dec 24). */
  labelLift: 0.75,
  /** A button's own words with nothing beside them (Zaki, Dec 26). */
  buttonWordsLift: 0.375,
  /** The selected tab's name, onto its icon's middle (Zaki, Dec 31). */
  tabNameLift: 1.2,
  /** A letter's body, tails left out, onto the middle of a highlight (Zaki's phone, Dec 31). */
  bodyLift: 0.56,
  /** The "Link account" line's words, onto the line of its × (Zaki's phone, Dec 30). */
  linkLineEm: 0.084,
  /** A tab screen's title, as a share of its own height. */
  rootTitle: '11%',
  /** The middle of a note's first line of words, in dp below the line's top: its icon goes there. */
  noteWordsMiddle: 8,
} as const;

// The system font (English) is centred in a text, but a field draws it higher than its placeholder.
export const latinDrop = {
  /** Typed words beside a field's icon, in dp (Zaki, Dec 31). */
  typedBesideIcon: 2,
} as const;

export type LanguageTokens = {
  isArabic: boolean;
  fontFamily: string | undefined;
  typography: Typography;
};

export const languageTokens: Record<'ar' | 'en', LanguageTokens> = {
  ar: { isArabic: true, fontFamily: 'Tajawal', typography: makeTypography('500') },
  en: { isArabic: false, fontFamily: undefined, typography: makeTypography('600') },
};

function useAppLanguage(): 'ar' | 'en' {
  const { i18n } = useTranslation();
  return i18n.language === 'en' ? 'en' : 'ar';
}

/** Font tokens for the current app language, for the few inline styles outside a sheet. */
export function useLanguageTokens(): LanguageTokens {
  return languageTokens[useAppLanguage()];
}

// React Native 0.88 removed `StyleSheet.NamedStyles` (the constraint `createStyles` used
// to check every sheet entry against ViewStyle | TextStyle | ImageStyle). This is exactly
// what it was: each entry of the sheet must be a view, text or image style. The constraint
// matters beyond validation — it is the contextual type that keeps string literals in the
// factories narrow (e.g. `alignItems: 'center'` stays `'center'` instead of widening to
// `string`, which the style props no longer accept).
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/** Returns a hook giving the style sheet for the current app language (built once per language). */
export function createStyles<T extends NamedStyles<T>>(factory: (t: LanguageTokens) => T): () => T {
  const sheets: Partial<Record<'ar' | 'en', T>> = {};
  return function useStyles() {
    const language = useAppLanguage();
    return (sheets[language] ??= StyleSheet.create(factory(languageTokens[language])));
  };
}

// ---------------------------------------------------------------------------
// Radius
// ---------------------------------------------------------------------------
// Base scale from Component Showcase designMd `rounded` YAML block (sm/DEFAULT/md/lg/xl/full).
// `badge` is pinned independently at the DESIGN.md-locked 4px regardless of the base scale, per
// the resolution above.

export const radius = {
  sm: 4,
  DEFAULT: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
  /** Locked per DESIGN.md §7/§12 — badges must never become pill-shaped. */
  badge: 4,
} as const;

/** A row of a list you choose from, in a sheet: a filter, a person, a country (Zaki, Dec 31). */
export const choiceRow = {
  // 44 read as too small on the phone (Zaki, Dec 31).
  height: 48,
} as const;

// ---------------------------------------------------------------------------
// Elevation (DESIGN.md §6 — subtle elevation for standalone surfaces, no permanent borders)
// ---------------------------------------------------------------------------
// Shadow values from the Component Showcase's Elevation & Depth section. Level 0/1 (base canvas,
// grouped/repeated-row surfaces) intentionally carry no shadow — Level 1's shadow-less flat
// treatment is used together with subtle dividers per DESIGN.md §6, not this phase's concern
// (no row/card component is built in Phase 2). elevation1 is the shadow of standalone surfaces
// (Toast, AppHeader, cards); `sheet` is the BottomSheet's own.

export const elevation = {
  none: {
    light: { shadowColor: 'transparent', shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
    dark: { shadowColor: 'transparent', shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
  },
  /** Sticky elements / floating actions / Toast (Component Showcase Level 2). */
  elevation1: {
    light: {
      shadowColor: 'rgba(15, 23, 42, 0.14)',
      shadowOffset: { width: 0, height: 4 },
      shadowRadius: 16,
      shadowOpacity: 1,
      elevation: 5,
    },
    dark: {
      shadowColor: 'rgba(0, 0, 0, 0.45)',
      shadowOffset: { width: 0, height: 4 },
      shadowRadius: 16,
      shadowOpacity: 1,
      elevation: 4,
    },
  },
  /**
   * The list rows' cards: people, transactions, occasions. Much closer to the card than
   * `elevation1` (Zaki, Dec 31: too big, in both themes).
   */
  card: {
    light: {
      shadowColor: 'rgba(15, 23, 42, 0.14)',
      shadowOffset: { width: 0, height: 1 },
      shadowRadius: 4,
      shadowOpacity: 1,
      elevation: 1,
    },
    dark: {
      shadowColor: 'rgba(0, 0, 0, 0.45)',
      shadowOffset: { width: 0, height: 1 },
      shadowRadius: 4,
      shadowOpacity: 1,
      elevation: 1,
    },
  },
  /** The bottom sheet's own shadow, cast upwards on the scrim. */
  sheet: {
    light: {
      shadowColor: 'rgba(15, 23, 42, 0.18)',
      shadowOffset: { width: 0, height: -8 },
      shadowRadius: 24,
      shadowOpacity: 1,
      elevation: 8,
    },
    dark: {
      shadowColor: 'rgba(0, 0, 0, 0.5)',
      shadowOffset: { width: 0, height: -8 },
      shadowRadius: 24,
      shadowOpacity: 1,
      elevation: 8,
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------
// DESIGN.md §48 states qualitative motion principles only (immediate feedback, short/purposeful,
// interruptible, avoid decorative overload) and the Component Showcase's designMd defines no
// numeric duration/easing values anywhere. No duration/easing constants are defined here — adding
// them would mean inventing numbers, which T006 explicitly forbids. Revisit once a concrete value
// is approved in DESIGN.md or the Component Showcase.

// ---------------------------------------------------------------------------
// Icon sizing (DESIGN.md §9 — Solar Icons (Broken), "keep stroke weight visually consistent")
// ---------------------------------------------------------------------------
// The only concrete numbers given anywhere in either source are in the Component Showcase's
// BottomNavigation spec ("24px unified geometric 1.75px outline stroke"). Reused here as the
// system default since no other icon-sizing value is defined in either source.

export const icon = {
  size: 24,
  strokeWidth: 1.75,
} as const;

// ---------------------------------------------------------------------------
// Component sizing
// ---------------------------------------------------------------------------
// Only sizes explicitly given in the Component Showcase are pinned as fixed numeric tokens.
// Plain TextInput height is deliberately NOT pinned to a fixed number — the Component Showcase
// only gives fixed heights for the specialized MoneyInput (80px) and FormSelector (60px)
// variants, not the base TextInput this feature's forms use. TextInput's height is left
// token-driven (space-4 vertical padding + body/bodyStrong line-height) rather than inventing a
// number no source specifies.

export const componentSize = {
  buttonHeight: 52,
  attachmentTile: 64,
  attachmentRemoveBadge: 22,
  attachmentRemoveIcon: 12,
  /** Inside the tile's corner: Android takes no touches outside a parent's bounds. */
  attachmentRemoveOffset: 4,
  attachmentDashedWidth: 1.5,
} as const;

/** 012 profile hero watermark opacity per scheme (spec FR-002: dark 10%, light 7%). */
export const heroWordmarkOpacity = { dark: 0.1, light: 0.07 } as const;

/**
 * The person's and the account's hero card: its base under Home's colour blobs (`homeHero`), its
 * texts and badge.
 */
export const heroCard = {
  light: {
    base: '#F5F7FB',
    text: {
      primary: colorsLight.textPrimary,
      label: colorsLight.textMuted,
      icon: '#334155',
    },
    border: {
      borderWidth: 1,
      borderColor: 'rgba(15, 23, 42, 0.06)',
    } satisfies ViewStyle,
    shadow: {
      shadowColor: '#0B0F17',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 14,
      elevation: 2,
    } satisfies ViewStyle,
  },
  dark: {
    base: '#111823',
    text: {
      primary: '#FFFFFF',
      label: 'rgba(255, 255, 255, 0.60)',
      icon: 'rgba(255, 255, 255, 0.70)',
    },
    badge: {
      background: 'rgba(255, 255, 255, 0.07)',
      border: 'rgba(255, 255, 255, 0.10)',
    },
  },
} as const;

/** About's wavy shape behind the app's mark: its gradient and its thin edge. */
export const aboutShape = {
  light: { from: '#22304A', to: '#0F172A', edge: 'rgba(255, 255, 255, 0.10)' },
  dark: { from: '#3A4B66', to: '#1F2C40', edge: 'rgba(255, 255, 255, 0.16)' },
} as const;

/** The app icon's own colours, the same in both themes (icon-source/nuqta-icon-foreground.svg). */
export const appMark = { bowl: '#F8FAFC', dotFrom: '#4ADE80', dotTo: '#16A34A' } as const;

/**
 * Home hero (owner, 2026-12-17): soft colour blobs with no card. Green sits in the top
 * start corner, red low on the end side, and the hero fades into the page background. When
 * everything is settled the blobs turn grey and the hero shows one word.
 *
 * `greeting` is Home's alone, and `text.secondary` the small labels at Home and on a person's card.
 * `caption` is the small line under the name on the person's, the account's, About's and Settings'
 * heroes.
 */
export const homeHero = {
  light: {
    blob: {
      received: { color: '#6FD993', opacity: 0.95 },
      paid: { color: '#F0B9BF', opacity: 0.9 },
      warm: { color: '#E9E2BE', opacity: 0.55 },
      settled: { color: '#C3CBD6', opacity: 0.95 },
      settledSoft: { color: '#DCE1E8', opacity: 0.6 },
    },
    // Darker than the muted grey (Zaki, Dec 26): these words sit on the green and the red.
    text: { primary: colorsLight.textPrimary, secondary: '#475569' },
    greeting: { lead: colorsLight.textMuted, name: '#38455A' },
    caption: '#38455A',
    amount: {
      received: '#0E6B3A',
      paid: '#C2283A',
      zero: colorsLight.textMuted,
      settled: '#334155',
    },
    // Settled hero (owner, 2026-12-19): the faint خالص lettering, and the line under it.
    settled: { lettering: '#B9BEC6', subtitle: colorsLight.textMuted },
  },
  dark: {
    blob: {
      received: { color: '#1FA34A', opacity: 0.95 },
      paid: { color: '#7A1F25', opacity: 0.85 },
      warm: { color: '#5A5A2E', opacity: 0.45 },
      settled: { color: '#5B6576', opacity: 0.75 },
      settledSoft: { color: '#3A4252', opacity: 0.5 },
    },
    // Light greys (Zaki, Dec 26): these words sit on the green and the red.
    text: { primary: '#FFFFFF', secondary: '#CBD5E1' },
    greeting: { lead: '#E2E8F0', name: '#FFFFFF' },
    caption: '#B9C6D4',
    // Green and red as in light (Zaki, Dec 26), brighter than the dots so they stand off the green
    // and the red behind them.
    amount: {
      received: '#4ADE80',
      paid: '#F87171',
      zero: 'rgba(255, 255, 255, 0.60)',
      settled: '#E2E8F0',
    },
    settled: { lettering: '#383C42', subtitle: '#777A7D' },
  },
  dot: { received: '#22C55E', paid: '#EF4444' },
} as const;

// ---------------------------------------------------------------------------
// Structural constants
// ---------------------------------------------------------------------------
// Universal, non-design-decision constants (not a color/spacing/radius/typography value from the
// approved sources — just the standard hairline width used wherever a token above calls for a
// border/ring).

export const hairlineWidth = 1;

/**
 * The bones of a loading skeleton (Zaki's drawings, Dec 29). See-through, so they read on the page,
 * on a card and on a hero's grey blobs alike.
 */
export const skeletonBone = {
  light: 'rgba(100, 116, 139, 0.18)',
  dark: 'rgba(120, 148, 190, 0.2)',
} as const;

/** The light that sweeps across the bones (Zaki, Dec 30, 182-name-sweep-comma.gif). */
export const skeletonShine = {
  light: { color: '#FFFFFF', opacity: 0.7 },
  dark: { color: '#BED2F0', opacity: 0.31 },
} as const;

/**
 * 1px bottom hairline separating a header layer from the page surface below it.
 * Uses the theme's `divider` colour in both light and dark themes (no shadow).
 */
export const headerDivider = {
  light: {
    borderBottomWidth: hairlineWidth,
    borderBottomColor: colorsLight.divider,
  },
  dark: {
    borderBottomWidth: hairlineWidth,
    borderBottomColor: colorsDark.divider,
  },
} as const satisfies Record<'light' | 'dark', ViewStyle>;

// ---------------------------------------------------------------------------
// Runtime color resolution
// ---------------------------------------------------------------------------
// Minimal light/dark resolution via the OS color scheme (DESIGN.md Theme: Light/Dark/System).
// Resolving a user's explicit `system|light|dark` profile preference (once profile data is
// available at runtime) is out of scope here — this hook only implements the "system" default,
// which is what every primitive needs to render at all before that preference wiring exists.

/** True inside a `BottomSheet`: its contents get the sheet's card colours and card shadow. */
export const SheetScope = createContext(false);

const onSheet = (colors: Record<ColorRole, string>): Record<ColorRole, string> => ({
  ...colors,
  surface: colors.sheetCard,
  surfaceSubtle: colors.sheetCardSubtle,
  divider: colors.sheetDivider,
});
const sheetColorsLight = onSheet(colorsLight);
const sheetColorsDark = onSheet(colorsDark);

export function useColors(): Record<ColorRole, string> {
  const dark = useColorScheme() === 'dark';
  const inSheet = useContext(SheetScope);
  if (inSheet) return dark ? sheetColorsDark : sheetColorsLight;
  return dark ? colorsDark : colorsLight;
}

/** Shadow of a card: `elevation1`, or its own on a light sheet, which is close in tone. */
export function useCardShadow(): ViewStyle {
  const scheme = useElevationScheme();
  const inSheet = useContext(SheetScope);
  return inSheet && scheme === 'light' ? sheetCardShadowLight : elevation.elevation1[scheme];
}

const sheetCardShadowLight: ViewStyle = {
  // Faint (Zaki, Dec 31: the two layers before read as too much).
  boxShadow: '0 1px 3px rgba(16, 24, 40, 0.07)',
};

/** Resolves which half of an `elevation.*` shadow pair (light/dark) to use, matching `useColors`. */
export function useElevationScheme(): 'light' | 'dark' {
  const scheme = useColorScheme();
  return scheme === 'dark' ? 'dark' : 'light';
}

/** Bottom 1px hairline divider for headers, matching `useColors` / `useElevationScheme`. */
export function useHeaderDivider(): ViewStyle {
  return headerDivider[useElevationScheme()];
}
