/**
 * Typed design tokens — nuqta design system.
 *
 * Source of truth order (per files/design/DESIGN.md §2 and specs/design-system.md):
 *   1. Approved Component Showcase (canonical Stitch project `No2oot-Tracker`,
 *      projects/12012389103018665898 — its designTheme.designMd)
 *   2. files/design/DESIGN.md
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
 *     reused as `neutral`, and the filled `destructive` treatment is not used for delete actions.
 *   - TextInput has no permanent visible border by default (DESIGN.md §6/§10); Stitch's prose
 *     description of MoneyInput/FormSelector as "bordered by border-default" is not applied to the
 *     shared TextInput primitive.
 *
 * No numeric value below is invented — every value traces to DESIGN.md or the Component
 * Showcase's designMd, except where a comment says otherwise (documented gaps, not filled with
 * invented numbers).
 */

import { useColorScheme } from 'react-native';

import { appLanguage } from '@/i18n';

// ---------------------------------------------------------------------------
// Color
// ---------------------------------------------------------------------------
// Semantic roles per DESIGN.md §5. Values taken from the Component Showcase's newer semantic
// token set (…-light / …-dark), which is what the Showcase's own Components section (§Button,
// §MoneyInput, §TransactionRow, etc.) actually references — not the older auto-generated
// Material3 palette also present in the same theme (primary/on-primary/surface-container-*),
// which no component description in the Showcase uses.

export const colorsLight = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceSubtle: '#F1F5F9',
  surfaceElevated: '#FFFFFF',
  overlay: 'rgba(15, 23, 42, 0.4)',

  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  textDisabled: '#CBD5E1',
  textInverse: '#FFFFFF',

  divider: '#F1F5F9',
  borderDefault: '#E2E8F0',
  borderStrong: '#CBD5E1',

  primary: '#0F172A',
  primaryPressed: '#334155',
  primarySubtle: '#F1F5F9',
  primaryText: '#FFFFFF',

  received: '#16A34A',
  receivedSurface: '#DCFCE7',
  paid: '#DC2626',
  paidSurface: '#FEE2E2',
  neutral: '#64748B',
  neutralSurface: '#F1F5F9',

  // Destructive (account/data deletion) reuses the paid-subtle surface tone — the Component
  // Showcase defines no separate "destructive-subtle" token, and DESIGN.md does not ask for one.
  destructive: '#DC2626',
  destructiveSurface: '#FEE2E2',

  // No explicit "focus" color exists in the Component Showcase or DESIGN.md; the nearest defined
  // semantic role is feedback-info, which is what is reused here rather than inventing a new hue.
  focus: '#0284C7',
  error: '#DC2626',
  success: '#16A34A',
  warning: '#D97706',
  // 004 blocked-record badge (DESIGN.md §43 Sync state): the warning hue at a subtle surface tone.
  warningSurface: '#FEF3C7',
} as const;

export const colorsDark = {
  background: '#0B0F17',
  surface: '#131B26',
  surfaceSubtle: '#1C2634',
  surfaceElevated: '#222F40',
  overlay: 'rgba(0, 0, 0, 0.75)',

  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textDisabled: '#334155',
  textInverse: '#0F172A',

  divider: '#1A2332',
  borderDefault: '#243245',
  borderStrong: '#3B4D66',

  primary: '#F8FAFC',
  primaryPressed: '#E2E8F0',
  primarySubtle: '#1C2634',
  primaryText: '#0B0F17',

  received: '#22C55E',
  receivedSurface: '#052E16',
  paid: '#EF4444',
  paidSurface: '#450A0A',
  neutral: '#94A3B8',
  neutralSurface: '#1E293B',

  destructive: '#EF4444',
  destructiveSurface: '#450A0A',

  focus: '#38BDF8',
  error: '#EF4444',
  success: '#22C55E',
  warning: '#F59E0B',
  warningSurface: '#451A03',
} as const;

export type ColorRole = keyof typeof colorsLight;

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

const isArabic = appLanguage === 'ar';
const weight600 = (isArabic ? '500' : '600') as '500' | '600';

export const typography = {
  display: { fontSize: 36, fontWeight: '700', lineHeight: 46, letterSpacing: -0.5 },
  displayMobile: { fontSize: 30, fontWeight: '700', lineHeight: 38, letterSpacing: -0.5 },
  title: { fontSize: 22, fontWeight: '700', lineHeight: 30 },
  headline: { fontSize: 17, fontWeight: weight600, lineHeight: 24 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 22 },
  bodyStrong: { fontSize: 15, fontWeight: weight600, lineHeight: 22 },
  secondary: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  caption: { fontSize: 11, fontWeight: '500', lineHeight: 16 },
  amountLarge: { fontSize: 32, fontWeight: '700', lineHeight: 40, letterSpacing: -0.5 },
  amountMedium: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
  amountSmall: { fontSize: 15, fontWeight: weight600, lineHeight: 20 },
} as const;

// Tajawal is the Arabic UI font (DESIGN.md §8, approved 2026-10-21). Registered natively by the
// `expo-font` config plugin (app.json) as one family; the `fontWeight` tokens above pick the face:
// 400 Regular, 500 Medium, 600 and 700 Bold (Tajawal has no SemiBold; 600 takes the nearer heavier
// face, as in CSS). Applied only to the Arabic UI — Tajawal also carries Latin glyphs, and English
// keeps the system font.
export const fontFamily = appLanguage === 'ar' ? 'Tajawal' : undefined;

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

// ---------------------------------------------------------------------------
// Elevation (DESIGN.md §6 — subtle elevation for standalone surfaces, no permanent borders)
// ---------------------------------------------------------------------------
// Shadow values from the Component Showcase's Elevation & Depth section. Level 0/1 (base canvas,
// grouped/repeated-row surfaces) intentionally carry no shadow — Level 1's shadow-less flat
// treatment is used together with subtle dividers per DESIGN.md §6, not this phase's concern
// (no row/card component is built in Phase 2). elevation1/elevation2 below are what Dialog/Toast/
// AppHeader (Phase 2 primitives) actually need.

export const elevation = {
  none: {
    light: { shadowColor: 'transparent', shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
    dark: { shadowColor: 'transparent', shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
  },
  /** Sticky elements / floating actions / Toast (Component Showcase Level 2). */
  elevation1: {
    light: {
      shadowColor: 'rgba(15, 23, 42, 0.08)',
      shadowOffset: { width: 0, height: 4 },
      shadowRadius: 16,
      shadowOpacity: 1,
      elevation: 4,
    },
    dark: {
      shadowColor: 'rgba(0, 0, 0, 0.45)',
      shadowOffset: { width: 0, height: 4 },
      shadowRadius: 16,
      shadowOpacity: 1,
      elevation: 4,
    },
  },
  /** Modal overlays — Dialog / BottomSheet (Component Showcase Level 3). */
  elevation2: {
    light: {
      shadowColor: 'rgba(15, 23, 42, 0.12)',
      shadowOffset: { width: 0, height: -8 },
      shadowRadius: 24,
      shadowOpacity: 1,
      elevation: 8,
    },
    dark: {
      shadowColor: 'rgba(15, 23, 42, 0.12)',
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
} as const;

// ---------------------------------------------------------------------------
// Structural constants
// ---------------------------------------------------------------------------
// Universal, non-design-decision constants (not a color/spacing/radius/typography value from the
// approved sources — just the standard hairline width used wherever a token above calls for a
// border/ring).

export const hairlineWidth = 1;

// ---------------------------------------------------------------------------
// Runtime color resolution
// ---------------------------------------------------------------------------
// Minimal light/dark resolution via the OS color scheme (DESIGN.md Theme: Light/Dark/System).
// Resolving a user's explicit `system|light|dark` profile preference (once profile data is
// available at runtime) is out of scope here — this hook only implements the "system" default,
// which is what every primitive needs to render at all before that preference wiring exists.

export function useColors(): Record<ColorRole, string> {
  const scheme = useColorScheme();
  return scheme === 'dark' ? colorsDark : colorsLight;
}

/** Resolves which half of an `elevation.*` shadow pair (light/dark) to use, matching `useColors`. */
export function useElevationScheme(): 'light' | 'dark' {
  const scheme = useColorScheme();
  return scheme === 'dark' ? 'dark' : 'light';
}

export const tokens = {
  colorsLight,
  colorsDark,
  spacing,
  typography,
  fontFamily,
  radius,
  elevation,
  icon,
  componentSize,
  hairlineWidth,
} as const;

export default tokens;
