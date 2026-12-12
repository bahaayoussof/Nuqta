/**
 * Color palettes (semantic roles, light + dark). Split out of tokens.ts with no imports so the
 * Expo config (app.config.ts, run in Node) can read the same values for the native splash
 * screen. Import from `./tokens` in app code; tokens.ts re-exports these unchanged.
 */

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
  // Bottom sheets: darker than `surface` in light, so a card on the sheet stands out.
  sheetSurface: '#EDF1F6',
  sheetHandle: '#C2CBD6',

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

  // 012 profile hero (spec FR-002): light = white to #F7F8FB, wordmark near-black (opacity in
  // tokens.ts `heroWordmarkOpacity`).
  heroStart: '#FFFFFF',
  heroEnd: '#F7F8FB',
  wordmark: '#0F172A',
} as const;

export const colorsDark = {
  background: '#0B0F17',
  surface: '#131B26',
  surfaceSubtle: '#1C2634',
  surfaceElevated: '#222F40',
  overlay: 'rgba(0, 0, 0, 0.75)',
  sheetSurface: '#222F40',
  sheetHandle: '#3B4D66',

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

  // 012 profile hero (spec FR-002): radial gradient surfaceSubtle → background, wordmark white.
  heroStart: '#1C2634',
  heroEnd: '#0B0F17',
  wordmark: '#FFFFFF',
} as const;

export type ColorRole = keyof typeof colorsLight;
