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
  background: '#EDF1F6',
  surface: '#FCFDFF',
  surfaceSubtle: '#E4E9F0',
  surfaceElevated: '#FCFDFF',
  // The BottomSheet scrim, the same in both themes (owner, 2026-12-17).
  overlay: 'rgba(0, 0, 0, 0.5)',
  // Bottom sheets: the card is lighter than the sheet in both themes. Inside a sheet `useColors`
  // serves `sheetCard*` / `sheetDivider` as `surface`, `surfaceSubtle` and `divider`.
  sheetSurface: '#EDF1F6',
  sheetHandle: '#C2CBD6',
  sheetCard: '#FCFDFF',
  sheetCardSubtle: '#E4E9F0',
  sheetDivider: '#E2E8F0',

  textPrimary: '#0F172A',
  // The greys, `received`, `success` and `warning` read at 4.5:1 or more on `surface` and on
  // `background` (audit Dec 24, #16). tests/unit/lib/contrast.test.ts holds them to it.
  textSecondary: '#5F6C80',
  textMuted: '#5F6C80',
  textDisabled: '#CBD5E1',
  textInverse: '#FFFFFF',

  divider: '#E2E8F0',
  borderDefault: '#D6DCE5',
  borderStrong: '#C2CBD6',

  primary: '#0F172A',
  primaryPressed: '#334155',
  primarySubtle: '#E4E9F0',
  primaryText: '#FFFFFF',

  received: '#15793A',
  receivedSurface: '#DCFCE7',
  paid: '#DC2626',
  paidSurface: '#FEE2E2',
  neutral: '#475569',
  neutralSurface: '#E4E9F0',

  // Destructive (account/data deletion) reuses the paid-subtle surface tone — the Component
  // Showcase defines no separate "destructive-subtle" token, and DESIGN.md does not ask for one.
  destructive: '#B91C1C',
  destructiveSurface: '#FEE2E2',
  // Label on a filled destructive button.
  destructiveText: '#FFFFFF',

  // No explicit "focus" color exists in the Component Showcase or DESIGN.md; the nearest defined
  // semantic role is feedback-info, which is what is reused here rather than inventing a new hue.
  focus: '#0284C7',
  error: '#DC2626',
  success: '#15793A',
  warning: '#A64B08',
  // 004 blocked-record badge (DESIGN.md §43 Sync state): the warning hue at a subtle surface tone.
  warningSurface: '#FEF3C7',

  // 012 profile hero (spec FR-002): light = white to #F7F8FB, wordmark near-black (opacity in
  // tokens.ts `heroWordmarkOpacity`).
  heroStart: '#FFFFFF',
  heroEnd: '#F7F8FB',
  wordmark: '#0F172A',

  // Support photo attachment tiles & remove badge.
  attachmentRemoveBg: '#0F172A',
  attachmentRemoveBorder: '#FFFFFF',
  attachmentRemoveIcon: '#FFFFFF',
  attachmentAddBorder: '#C2CBD6',
  attachmentAddIcon: '#64748B',
} as const;

export const colorsDark = {
  background: '#0B0F17',
  surface: '#131B26',
  surfaceSubtle: '#1C2634',
  surfaceElevated: '#222F40',
  overlay: 'rgba(0, 0, 0, 0.5)',
  sheetSurface: '#0F1722',
  sheetHandle: '#3A4A61',
  sheetCard: '#1A2434',
  sheetCardSubtle: '#243145',
  sheetDivider: '#2A374B',

  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#8492A6',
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
  destructiveText: '#FFFFFF',

  focus: '#38BDF8',
  error: '#EF4444',
  success: '#22C55E',
  warning: '#F59E0B',
  warningSurface: '#451A03',

  // 012 profile hero (spec FR-002): radial gradient surfaceSubtle → background, wordmark white.
  heroStart: '#1C2634',
  heroEnd: '#0B0F17',
  wordmark: '#FFFFFF',

  // Support photo attachment tiles & remove badge.
  attachmentRemoveBg: '#0B0F17',
  attachmentRemoveBorder: '#343E4E',
  attachmentRemoveIcon: '#C8D2E0',
  attachmentAddBorder: '#303C4C',
  attachmentAddIcon: '#6E7A8C',
} as const;

export type ColorRole = keyof typeof colorsLight;
