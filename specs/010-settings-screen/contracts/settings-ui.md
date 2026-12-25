# UI Contract: Settings and About (010)

**Spec**: [../spec.md](../spec.md) | **Research**: [../research.md](../research.md)

What the user sees and what each element does. Tokens and components are named as in
`src/design-system/`; no new colours, fonts or icon packages (FR-018).

---

## 1. Settings screen — `src/app/(app)/(tabs)/settings.tsx`

Root tab screen, `background` colour, canonical BottomNavigation with Settings selected (Bold gear).

```text
┌ AppHeader variant="root"  title = common:nav.settings  (no screen icon, no action) ┐
│                                                                                     │
│ ┌ FormGroup (no title) ───────────────────────────────────────────────────────────┐ │
│ │ SyncStatusIndicator → SettingsRow  (icon · state text · chevron if action)      │ │
│ │ ▔▔▔▔▔▔▔▔ progress bar (syncing only)                                            │ │
│ └──────────────────────────────────────────────────────────────────────────────────┘ │
│ (no label: one row)                                                                 │
│ ┌ FormGroup ───────────────────────────────────────────────────────────────────────┐ │
│ │ [account]  settings:rows.account                                        ‹ chevron │ │
│ └──────────────────────────────────────────────────────────────────────────────────┘ │
│ settings:sections.preferences                                                       │
│ ┌ FormGroup ───────────────────────────────────────────────────────────────────────┐ │
│ │ [palette]  settings:rows.appearance        [ تلقائي | فاتح | داكن ]  SegmentedControl│ │
│ └──────────────────────────────────────────────────────────────────────────────────┘ │
│ settings:sections.about                                                             │
│ ┌ FormGroup ───────────────────────────────────────────────────────────────────────┐ │
│ │ [book]     settings:rows.about                                          ‹ chevron │ │
│ │ ──────────────────────────────────────────────────────────────────────────────── │ │
│ │ [support]  settings:rows.support                                        ‹ chevron │ │
│ └──────────────────────────────────────────────────────────────────────────────────┘ │
└ BottomNavigation (5 tabs, settings selected) ───────────────────────────────────────┘
```

- Content in a `ScrollView`, padding `space4`, gap between sections `space6` (export `gap-6`).
- Section title: caption size, semibold, `textMuted`, start-aligned, `space2` above its group
  (export `text-xs font-semibold text-slate-400 mb-2 px-2`). Local style, as on other list screens.
- **All export rows shown** (owner 2026-12-09, FR-005, FR-012, FR-013), in the export's order:
  (no label) Account · التفضيلات (Appearance, Language) · البيانات (Backup toggle, Restore, Export) ·
  الخصوصية (Privacy policy, Delete account — red) · عن التطبيق (About, Support).
- A section label shows only over a group of two or more rows (owner 2026-12-10): the one-row
  Account group has none. The version is not a Settings row; it is at the end of About (§4).
- **Coming-soon rows** (Language, Backup, Restore, Export, Privacy policy, Support): normal row look
  (icon + chevron; Backup shows an RN `Switch`, always off), tap → the app's `Toast` with
  `settings:comingSoon` for `TOAST_MS` (3 s, `useTimedFlag`), above the content at the bottom of the
  screen. No navigation, no state change.

### Rows

| Row | Icon | Label key | End of row | Tap | Role / a11y label |
|---|---|---|---|---|---|
| Sync | per state (§3) | per state (§3) | chevron only with an action | per state (§3) | `button` with action, else `text`; label = text (static "Syncing" label while syncing) |
| Account | `account` | `rows.account` | chevron | `router.push('/(app)/account')` | `button`; label |
| Appearance | `palette` (Solar Broken `palette-2`, owner 2026-12-10) | `rows.appearance` | `SegmentedControl size="compact"` (3 options; export: 32 px track, `p-1`, segments `px-2.5 py-1`, 12 px text, radii 12/8, sized to its text; row label and option labels stay at design size at every font size (`allowFontScaling={false}`), so the row stays on one line (owner 2026-12-10); on a screen too narrow even at design size the control still moves under the label, never cut off) | option tap → apply + save (§2) | row = `text`; control = `radiogroup` labelled `rows.appearance`, options `radio` + `checked` |
| Language | `language` | `rows.language` | chevron | coming-soon toast | `button`; label |
| Backup | `backup` (Solar Broken `archive-up-minimalistic`, owner 2026-12-10) | `rows.backup` | RN `Switch`, value always `false` | coming-soon toast (switch change or row) | row = `text`; switch labelled `rows.backup` |
| Restore | `restore` | `rows.restore` | chevron | coming-soon toast | `button`; label |
| Export | `download` (Solar Broken `archive-down-minimalistic`, owner 2026-12-10) | `rows.export` | chevron | coming-soon toast | `button`; label |
| Privacy policy | `shield` | `rows.privacy` | chevron | coming-soon toast | `button`; label |
| Delete account | `trash` (destructive) | `rows.deleteAccount` | chevron (destructive) | same `Dialog` + `useDeleteAccount` flow as the Account screen (`auth:account.delete.*`) | `button`; label |
| About | `book` | `rows.about` | chevron | `router.push('/(app)/about')` | `button`; label |
| Support | `support` | `rows.support` | chevron | coming-soon toast | `button`; label |

Header: title only, no screen icon and no account button (owner 2026-12-10); the Account
row pushes `/(app)/account`. Back from Account returns to Settings.

### `SettingsRow` (new, `src/design-system/SettingsRow.tsx`) — replaces `SyncStatusBar`

```ts
interface SettingsRowProps {
  icon: IconName;
  label: string;              // up to 2 lines, then wraps; never cut off
  onPress?: () => void;       // present → Pressable button + direction-aware chevron
  value?: string;             // read-only end text (Version), LTR
  trailing?: ReactNode;       // end element (appearance control); shrinks before the label does
  warning?: boolean;          // icon in `warning` (sync attention only)
  destructive?: boolean;      // icon, label and chevron in `destructive` (delete account)
  progress?: number;          // 0–100 → 3 px bar on the bottom edge, testID "sync-progress-bar"
  accessibilityLabel?: string;
}
```

Visual: `surface` (from its `FormGroup`), min height 44, padding `space4`, gap `space3`, icon
`textSecondary` (or `warning`), label `textPrimary` medium, chevron `textMuted`, pressed state =
`surfaceSubtle`. Start alignment via parent `alignItems: 'flex-start'` (bug-035), chevron from
`i18n.dir()`. At large text sizes the `trailing` control may move under the label rather than clip.

---

## 2. Appearance control

| Option | Label key | Stored value | `Appearance.setColorScheme(...)` |
|---|---|---|---|
| Automatic (default) | `appearance.system` "تلقائي" / "System" (owner 2026-12-10) | `system` | `'unspecified'` (follows phone, live) |
| Light | `appearance.light` "فاتح" / "Light" | `light` | `'light'` (ignores phone) |
| Dark | `appearance.dark` "داكن" / "Dark" | `dark` | `'dark'` (ignores phone) |

- Tap → mode applies at once on every screen, sheet, dialog, toast and the status bar; Settings
  stays open (FR-008). Then the value is saved to AsyncStorage `nuqta.appearance`.
- Save fails → no message, the picked mode stays for this session, the last saved value is used next
  start (spec edge case).
- Fresh install / unknown stored value → Automatic selected.

---

## 3. Sync row states (unchanged texts except `synced`)

`SyncStatusIndicator` keeps today's priority (`syncIndicator` in `useSyncStatus.ts`) and texts.

| State | Icon | Text key (`sync:`) | Count form | Tap |
|---|---|---|---|---|
| synced (incl. pending/waiting with n = 0, and offline with nothing waiting) | `cloudCheck` | **`status.synced`** (new) | — | none, no chevron. **Not always shown** (owner, 2026-12-09): only for `SYNCED_FLASH_MS` (2 s) after the state becomes synced from a shown state, then no row; opening Settings already synced = no row |
| offline_pending | `cloudOff` | `status.pending` / `pendingFew` / `pendingOne` | `countedSyncKey` | foreground-only notice dialog |
| waiting | `clock` | same as offline_pending | `countedSyncKey` | foreground-only notice dialog |
| syncing | `refresh` | `status.syncing` + percent; progress bar | — | none, no chevron |
| attention | `alert` (warning colour) | `status.attention` / `attentionFew` / `attentionOne` | `countedSyncKey` | `router.push('/sync-issues')` |
| sign_in_required | `login` | `status.signInRequired` | — | sign-in help dialog → Sign in |
| deletion_pending | `clock` | `deletion.pending` | — | deletion status check + its outcome dialogs |
| account_deleted | `cloudOff` | `deletion.localOnly` | — | keep/remove dialog (`useDeletionNotices`) |

Count forms: Arabic `…Few` for 3–10, base otherwise; English `…One` for 1, base otherwise.
Announcements: `nextSyncAnnouncement` unchanged (state changes, 25/50/75 %, 100 % on finish).

---

## 4. About screen — `src/app/(app)/about.tsx`

Pushed on the `(app)` stack: no tab bar. `AppHeader` default variant, title `settings:about.title`,
back action labelled `settings:about.back` → `router.back()` (returns to Settings).

Content (padding `space6`, start-aligned):

1. App name — `home:header.title` ("نُقْطَة" / "Nuqta"), title style.
1b. Description — `settings:about.p1`…`p4`, four paragraphs, body style, `textSecondary`, the
   owner's text word for word (FR-015, owner change 2026-12-09).
2. Heading — `settings:about.creditsHeading` ("حقوق الأيقونات" / "Icon credits"), section style.
3. Credit line — `settings:about.credit`, body style, in a container with `direction: 'ltr'`, so
   the line reads and wraps left-to-right in both languages (FR-014). Text, exactly:
   `Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified.`
4. Version — `settings:about.version` ("الإصدار {{version}}" / "Version {{version}}") with
   `Constants.expoConfig?.version`, x.y.z only, no build number; caption style, `textMuted`, under
   the credit (moved from the Settings Version row, owner 2026-12-10). The last line, in the same
   style, says which over-the-air update runs, or that none was installed (owner, 2026-12-24).

Nothing else (FR-015): no other text, links, ratings or contact.

---

## 5. Removed from other screens

- `index.tsx`, `persons.tsx`, `transactions.tsx`, `occasions.tsx` (tabs): the
  `<SyncStatusIndicator />` element and its import. Per-record pending / needs-review badges
  unchanged (FR-004).
- Tabs layout: Settings is a real tab; no coming-soon toast or dimmed state (FR-001). The bar is
  five evenly spaced tabs; no centre plus.
- Tab headers (owner 2026-12-10, FR-002a): `AppHeader variant="root"` with the title only on all
  five tabs, title centred vertically. The Persons/Transactions/Occasions header add `Button`s are
  removed. Home keeps its account `HeaderIconAction`.

## 5b. FAB — `src/design-system/Fab.tsx` (owner 2026-12-10, FR-019)

56dp circle, `primary` fill / `primaryPressed` when pressed, `primaryText` icon (24), `elevation1`;
absolute `bottom: space4`, `end: space4` (left in Arabic) inside the screen, so 16dp above the tab
bar. Role `button`, label as below. Lists under it get `paddingBottom: FAB_CLEARANCE` (56 + 2×16).

*Superseded by owner 2026-12-12: one look everywhere — light: `#101827` fill, white `plus`; dark:
`#F5F7FA` fill, `#101827` `plus`; no border, no per-screen icon (the Icon column below no longer applies to the FAB). Person and
Occasion Details use the same component with `aboveAction` (16dp above the bottom action button).*

| Screen | Icon (`Icon` name) | Label key (`common:`) | Tap |
|---|---|---|---|
| Home | `plus` (Solar Broken `add`) | `add.any` إضافة / Add | `BottomSheet` (title `add.any`, icon `plus`) with three `SettingsRow`s: `add.transaction` (`billPlus`), `add.person` (`userPlus`), `add.occasion` (`gift`, same as the Occasions FAB) → close the sheet, `router.push` `/transaction/new`, `/person/new`, `/occasion/new` |
| Persons | `userAdd` (`user-plus-rounded`, the 009 icon) | `add.person` ضيف شخص / Add person | `/person/new` |
| Transactions | `billPlus` (modified: `bill-list` outline + plus) | `add.transaction` سجّل معاملة / Record transaction | `/transaction/new` |
| Occasions | `gift` (Solar Broken, plain, no plus) | `add.occasion` ضيف مناسبة / Add occasion | `/occasion/new` |
| Settings | — | — | no FAB |

---

## 6. Strings

New namespace `settings` (`src/i18n/locales/{ar,en}/settings.json`). English labels other than the
owner-approved ones are agent-written for owner review.

| Key | ar | en |
|---|---|---|
| `sections.preferences` | التفضيلات | Preferences |
| `sections.about` | عن التطبيق | About the app |
| `rows.account` | الحساب والملف الشخصي | Account and profile |
| `rows.appearance` | المظهر | Appearance |
| `rows.about` | عن نُقْطَة | About Nuqta |
| `appearance.system` | تلقائي | System |
| `appearance.light` | فاتح | Light |
| `appearance.dark` | داكن | Dark |
| `about.title` | عن نُقْطَة | About Nuqta |
| `about.back` | رجوع | Back |
| `about.creditsHeading` | حقوق الأيقونات | Icon credits |
| `about.credit` | Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified. | (same) |
| `rows.language` | اللغة | Language |
| `rows.backup` | النسخ الاحتياطي | Backup |
| `rows.restore` | استعادة البيانات | Restore data |
| `rows.export` | تصدير البيانات | Export data |
| `rows.privacy` | سياسة الخصوصية | Privacy policy |
| `rows.deleteAccount` | حذف الحساب | Delete account |
| `rows.support` | الدعم والمساعدة | Support and help |
| `sections.data` | البيانات | Data |
| `sections.privacy` | الخصوصية | Privacy |
| `comingSoon` | لسه هيتعمل | Coming soon |

Added to `sync.json`: `status.synced` = "كل تعديلاتك متزامنة" / "All changes synced".

Reused: `common:nav.settings` (screen title), `home:header.title` (app name on About).
