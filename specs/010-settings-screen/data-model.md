# Data Model: 010 Settings Screen

**Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

010 adds no server tables, no migrations, no local-store (SQLite) schema change and no sync entity.
The server `profiles.theme` column is left as it is and is neither read nor written (FR-009).

## 1. Appearance preference (device-local)

| Field | Value |
|---|---|
| Storage | AsyncStorage, key `nuqta.appearance` (device-wide, not per account) |
| Type | `AppearanceChoice = 'system' \| 'light' \| 'dark'` |
| Default | `'system'` (key missing, unreadable, or any other value) |
| Lifetime | Survives restarts, offline, sign-out, account switch. Removed by uninstall (no backup: `allowBackup: false`). |
| Owner in JS | TanStack query `['appearance']` (`staleTime: Infinity`, `networkMode: 'always'`) + one mutation (research R4) |
| Code home | `src/features/settings/appearance.ts` (pure helpers + load/save) and `useAppearance.ts` (query + mutation hooks) |

Mapping to the platform (research R1):

| Choice | `Appearance.setColorScheme` | Follows phone changes? |
|---|---|---|
| `system` | `'unspecified'` | Yes, live |
| `light` | `'light'` | No |
| `dark` | `'dark'` | No |

State flow:

```text
app start ──► read key ──► parse ──► setColorScheme ──► cache ['appearance'] ──► first screen
                 │ error → 'system'
user taps option ──► setColorScheme ──► cache = choice ──► AsyncStorage.setItem
                                                             │ error → logged, cache kept (session only)
```

Rules:

- Apply before persisting, so a failed write never leaves the screen on the old mode.
- Read errors never block start-up; the gate always opens.
- No validation beyond the three literals; nothing else is ever written to the key.

## 2. App version (read-only)

| Field | Value |
|---|---|
| Source | `Constants.expoConfig?.version` (`expo-constants`), from `app.json` `expo.version` |
| Today | `"0.1.0"` |
| Shown as | the string itself, LTR, Western digits, no prefix, no build number |
| Written by 010 | Never. `android.versionCode` stays unset (prebuild → 1); see research R7. |

## 3. Sync indicator (existing, unchanged model)

`SyncIndicator = { state: SyncIndicatorState; n: number; percent?: number }` from
`src/features/sync/useSyncStatus.ts` — no change to the type, the priority rules, the count
selection or the tap mapping. The only model-level change is presentational: `synced` (and
pending/waiting with `n <= 0`) now renders a row instead of nothing. State table:
[contracts/settings-ui.md §3](contracts/settings-ui.md).
