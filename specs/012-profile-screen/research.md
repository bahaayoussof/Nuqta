# Research: Profile and Account Screen (012)

Decisions taken while planning, each with the reason and what was rejected. "Verify" marks a fact
that the first implementation tasks confirm on DEV or the phone before the code depends on it.

## R1 — Wordmark rendering

- **Decision**: A `Wordmark` component in `src/design-system/Wordmark.tsx` draws the single path
  from `design/nuqta-wordmark.svg` with `react-native-svg` (already installed, 15.15.4; used by
  `Icon.tsx`). The viewBox is kept as is (`38 38 294.72 177.17`), and so are `fill-rule="evenodd"`,
  `stroke-width="0.7"` and `stroke-linejoin="round"`. Fill and stroke are `currentColor`, driven
  by the component's `color` prop; opacity is a prop.
- **Rationale**: no new dependency, no SVG transformer in Metro, one source of truth for the path.
- **Rejected**: `react-native-svg-transformer` (a new build dependency for one file); a PNG export
  (cannot recolour per theme).

## R2 — Hero background and watermark colours

- **Decision**: The gradient is an absolutely-filled `Svg` behind the hero content.
  - Dark: `RadialGradient`, centre `surfaceSubtle` (#1C2634) to `background` (#0B0F17).
  - Light: vertical `LinearGradient`, #FFFFFF to #F7F8FB (FR-002).
  - Wordmark: #FFFFFF at 10% in dark, `textPrimary` #0F172A at 7% in light.
  - All of these become palette roles (`heroStart`, `heroEnd`, `wordmark`) plus a `heroWordmarkOpacity`
    token per scheme, so the screen holds no raw colours (FR-008, Principle V).
- **Rationale**: `react-native-svg` gradients need no new dependency. The dark centre colour
  matches the reference by eye and is an existing palette value.
- **Rejected**: `expo-linear-gradient` (new dependency, and no radial gradient anyway).

## R3 — Sizes taken from the references

- **Finding**: the mockups' pixel scale does not match the tokens. The sign-out button is 92 px tall in
  an 824 px-wide frame, against `componentSize.buttonHeight` = 52 dp, so absolute pixel sizes
  cannot be converted.
- **Decision**: Spacing, type, radius, button height and icon sizes come from the existing tokens.
  Only proportions come from the images:
  - The wordmark is 60% of the screen width (495 / 824 px).
  - The avatar diameter is 34% of the wordmark width (168 / 495 px): 80 dp on a 390 dp screen. It
    is pinned as a new token, `componentSize.avatar = 80`, which also reserves the size a later
    real avatar will use (FR-003a).
  - The avatar is horizontally centred and its centre sits at about 87% of the wordmark's height,
    overlapping the bottom of the wordmark as drawn.
  - The card spans the screen width minus `spacing.margin` on each side and uses `radius.lg`. Each
    row is label (`secondary`) over value (`bodyStrong`) with `spacing.space4` padding and a
    `hairlineWidth` divider in `divider`.
  - The تغيير chip is the existing `Badge` with tone `info`. The pencil is the existing `pen` icon
    at 18 dp in `textMuted`.
- **Rejected**: converting pixel values directly (inconsistent scale; the owner forbade guessed sizes).

## R4 — Pinned actions, hero absorbs spare height (FR-007)

- **Decision**: The screen is laid out as follows:
  - `AppHeader` at the top.
  - A `ScrollView` with `contentContainerStyle={{ flexGrow: 1 }}`, containing the hero with
    `flexGrow: 1` and a minimum height equal to its natural content, then the card.
  - Below the `ScrollView`, outside it, a footer `View` with the two actions and
    `paddingBottom = insets.bottom + spacing.space6` (today's value).

  On a tall screen the hero grows and the card ends exactly above the footer. When the content
  does not fit, the content scrolls and the footer stays visible.
- **Rejected**: `marginTop: 'auto'` on the actions inside the scroll (puts the spare height
  between the card and the actions, which is defect 4); an absolute footer (overlaps the content).

## R5 — Bidirectional text (FR-005, FR-006)

- **Decision**:
  - The email value is wrapped in Unicode isolates (U+2066 LRI … U+2069 PDI) by a small pure
    helper, `isolateLtr()`. This fixes the character order in any paragraph.
  - Card rows align with `alignItems: 'flex-start'` on the column, never with `textAlign`
    (cerebrum, bug-035: under the root `direction: rtl`, an explicit `textAlign` puts the text on
    the far edge).
  - The hero column uses `alignItems: 'center'`.
  - The sign-in method is one translated string per case (`حساب Google`, `إيميل وكلمة سر`), never
    concatenated, so Android's first-strong detection sees Arabic first.
- **Verify**: on the phone in Arabic, check a long email that wraps (its paragraph direction is
  LTR inside an RTL column) and keep the isolates if Android honours them.
- **Rejected**: `writingDirection` (iOS only); building the string from parts (that caused defect 3).

## R6 — Sign-in methods and email state

- **Decision**: A new repository read, `getAccountDetails()`, calls `supabase.auth.getUser()`, which
  is fresh from the server and includes `new_email`. When that call fails offline, it falls back to
  the stored session's `user`. It returns `{ email, pendingEmail, signInMethods }`, where
  `signInMethods` comes from `user.identities[].provider` (`google`, `email`), falling back to
  `app_metadata.providers`.

  The Account screen reads it through a TanStack query, `['auth', 'accountDetails', userId]`.
  When `user.email` differs from `profile.email`, the same call updates `profiles.email` (RLS
  `profiles_update_own`), the session cache and the local store's cached profile (FR-018).
- **Only the confirmed address is ever written (owner 2026-12-10).** The sync writes `user.email`
  and nothing else; `user.new_email` (the pending address) is display-only and is never written
  to `profiles`, the session cache or the local store. A unit test covers a pending change: the
  profile row keeps the confirmed address.
- **Rationale**: no database trigger and no migration. The email follows the confirmed address the
  next time the screen loads, which is what FR-018 asks for.
- **Unknown methods**: when there is no session user at all (offline with an expired session), the
  sign-in method row shows "—" and no pencil or chip is offered. Edits need a connection anyway.
- **Rejected**: a trigger on `auth.users` (a migration and a security-definer function for a value the
  app can sync); storing the methods on `profiles` (schema change, duplicates data the provider holds).

## R7 — Email change flow (FR-014 to FR-018)

- **Decision**: `requestEmailChange(newEmail)` calls
  `supabase.auth.updateUser({ email }, { emailRedirectTo: OAUTH_REDIRECT_URL })`. "Secure email
  change" stays on, so the provider sends links to both addresses; the pending address is
  `user.new_email`.

  Clicking a link is verified server-side by the provider's `/verify` endpoint before any redirect,
  so the app does not need to exchange a code. A signed-in user who lands on `nuqta://callback` is
  sent to the tabs by the existing `(auth)` layout guard.

  Errors map to localized messages:

  | Provider error | Message |
  |---|---|
  | `email_exists` | "used by another account" |
  | `email_address_invalid` | "invalid" |
  | `over_email_send_rate_limit` | "try again later" |
  | network | `sync:errors.needsConnection` |

  The same-as-current check is done on the client.
- **Verify (DEV, first task)**:
  - The dashboard has "Secure email change" ON.
  - Opening only one link leaves `email` unchanged and `new_email` set.
  - Opening both links changes `email`.
  - Opening a link on the phone while signed in lands on Home without an error screen.
  - The error codes above are the ones actually returned.
- **Rejected**: handling `?code=` for email change in `callback.tsx` (not needed once `/verify` has
  applied the change; it would add a branch to a sensitive route).

## R8 — Password change (FR-019 to FR-021)

- **Decision**: `changePassword({ currentPassword, newPassword })` calls
  `supabase.auth.updateUser({ password, current_password })`. The installed auth-js already has the
  field (`types.d.ts:437`). The server enforces it only when the project setting "Require current
  password when updating" (`GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD`) is on.

  Errors:

  | Provider error | Result |
  |---|---|
  | wrong current password | "current password is wrong" (exact code to verify) |
  | `same_password` | "same as current" (separate from `weak_password`, unlike `completePasswordReset`) |
  | `weak_password` | provider rules message |
  | network | needs connection |

  The session stays on success: no `signOut`, unlike the reset flow.
- **Verify (DEV, first task)**:
  - The setting is ON.
  - A wrong current password is refused.
  - The exact error code is captured.
  - "Secure password change" (reauthentication nonce) is OFF; if it is on, every change would need
    an emailed OTP.
- **Fallback, owner approval needed**: if the setting cannot be enabled, verify the current
  password with `signInWithPassword` first. Rejected as the default because it replaces the
  session and fires `SIGNED_IN`, which the session cache and sync gate react to.

## R9 — Name change (FR-011 to FR-013)

- **Decision**: `updateDisplayName(name)` updates `profiles.display_name` and `updated_at` for the
  caller's row and returns the mapped `Profile`. The hook writes it into the session query cache,
  so Home and the Account screen re-render at once, and into the local store (`store.setProfile`)
  so it survives a restart offline.

  Validation reuses the sign-up rule: trim, then 1 to 100 characters, with the same message keys.
  The `displayName` zod field is extracted from `signUpSchema` into a shared `displayNameField`.
- **Rejected**: also writing `user_metadata.display_name` (nothing reads it after sign-up).

## R10 — Offline (FR-028)

- **Decision**: There is no connectivity listener; the app has none, and adding NetInfo is not
  needed. An edit is attempted, and a `network` category from the repository maps to the existing
  `sync:errors.needsConnection` copy. The screen displays from the cached profile and session.
- **Rejected**: adding `@react-native-community/netinfo` (a new dependency to pre-disable buttons).

## R11 — Edit screens

- **Decision**: Three routes under `src/app/(app)/account/` — `name.tsx`, `email.tsx` and
  `password.tsx` — each built from the existing `FormScreen` with no identity header, plus
  `TextInput` and react-hook-form + zod, the sign-up pattern.
  - The email screen puts the caveat in `FormScreen`'s `note`, visible before submitting (FR-016).
    After submitting it shows the "links sent" state and returns.
  - The password screen shows a success `Toast` on return.
  - The pencil and chip on the profile rows `router.push` to these routes.
- **Rejected**: `BottomSheet` editors (three fields plus a keyboard do not fit a sheet well, and the
  spec says the password change "opens a screen"; one pattern for all three is simpler).

## R12 — Actions styling (FR-029a)

- **Decision**:
  - Sign out keeps `Button variant="secondary"`.
  - Delete account uses a new `Button` variant, `destructive-text`: no border, no fill, `destructive`
    text colour, same height and touch target. It is added in `src/design-system/Button.tsx`
    (Principle V), not as a local `Pressable`.
  - Only two label values change: `auth:account.signOut` → «تسجيل الخروج» / "Sign out", and
    `auth:account.delete.action` → «حذف الحساب نهائياً» / "Delete account permanently". A grep shows
    both keys are used only on this screen and in its test. Dialog and flow keys are untouched.

## R13 — Docs that the spec supersedes

- **Decision**: DESIGN.md §36 gets a one-line note: identity is editable per 012, and actions stay
  at the bottom. 001 spec FR-023 gets a "superseded by 012 for name and email editing" note. Both
  are documentation-only edits inside 012's tasks.
