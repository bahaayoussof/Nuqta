# Contract: Account screen and edit routes (012)

## Routes

| Route | File | Opens from |
|---|---|---|
| `/(app)/account` | `src/app/(app)/account/index.tsx` (rewritten) | Settings row «الحساب والملف الشخصي», Home header |
| `/(app)/account/name` | `name.tsx` (new) | name row pencil |
| `/(app)/account/email` | `email.tsx` (new) | email row pencil (email-only accounts) |
| `/(app)/account/password` | `password.tsx` (new) | تغيير chip (only when the account has email/password) |

## Account screen tree

```text
AppHeader  title=auth:account.title («الحساب والملف الشخصي»)  back
ScrollView (contentContainer flexGrow 1)
  ProfileHero (flexGrow 1)           gradient + Wordmark (60% width) + placeholder avatar (80 dp, `account` icon)
    name  (title, centred)  ·  email (secondary, centred, LTR-isolated)
  ProfileCard                         4 × ProfileField, hairline dividers between
    الاسم            value  [pen]
    البريد الإلكتروني value  [pen (email-only) | lock reason (Google)]   (+ pending line when pendingEmail)
    كلمة السر        ••••••••  [Badge info «تغيير» | lock reason]
    طريقة تسجيل الدخول value
Footer (outside the scroll, pinned)  Toast(delete failure) · Button secondary «تسجيل الخروج» · Button destructive-text «حذف الحساب نهائياً»
Dialog (delete, unchanged copy) · SignOutDialogs (unchanged)
```

`ProfileHero`, `ProfileCard` and `ProfileField` live in `src/features/account/` because they are
used on this screen only. `Wordmark` and the `destructive-text` Button variant live in
`src/design-system/`.

## Accessibility (FR-030)

- Pencil and chip: `accessibilityRole="button"`, with labels "Edit name", "Edit email" and
  "Change password" (localized).
- A locked row reads its label, its value and its lock reason as one element, with no button role.
- The avatar is `accessible={false}` (decorative). The wordmark is `accessible={false}`.
- The touch targets of the pencil, the chip and the delete text are at least 44 dp (via `hitSlop`).

## Strings (auth namespace, ar / en)

Changed values: `account.title` → «الحساب والملف الشخصي» / "Account and profile";
`account.signOut` → «تسجيل الخروج» / "Sign out"; `account.delete.action` → «حذف الحساب نهائياً» /
"Delete account permanently"; `account.email` (label) → «البريد الإلكتروني» / "Email".

New keys under `account.`:

| Key | Purpose |
|---|---|
| `passwordLabel` | row label «كلمة السر» / "Password" |
| `change` | chip «تغيير» / "Change" |
| `signInMethod.label` | «طريقة تسجيل الدخول» / "Sign-in method" |
| `signInMethod.google` | «حساب Google» / "Google account" |
| `signInMethod.email` | «إيميل وكلمة سر» / "Email and password" |
| `signInMethod.unknown` | "—" |
| `locked.emailGoogle` | the email comes from the Google account |
| `locked.passwordGoogle` | signs in with Google, no password |
| `edit.name`, `edit.email` | accessibility labels |
| `nameEdit.title`, `nameEdit.save`, `nameEdit.saved` | name screen |
| `emailEdit.title`, `emailEdit.newLabel`, `emailEdit.caveat`, `emailEdit.save`, `emailEdit.sent`, `emailEdit.pending`, `emailEdit.errors.same`, `emailEdit.errors.inUse`, `emailEdit.errors.rateLimited` | email screen |
| `passwordEdit.title`, `passwordEdit.current`, `passwordEdit.new`, `passwordEdit.confirm`, `passwordEdit.save`, `passwordEdit.changed`, `passwordEdit.errors.currentRequired`, `passwordEdit.errors.wrongCurrent`, `passwordEdit.errors.same` | password screen |

(`account.displayName` and `account.email` stay plain strings used as row labels, so the edit keys
are under `nameEdit`, `emailEdit` and `passwordEdit` rather than nested under them.)

`account.emailEdit.caveat` (ar draft, owner to approve the wording): «تغيير الإيميل مش فوري: هنبعت
رابط تأكيد على إيميلك الحالي وعلى الإيميل الجديد، ولازم تفتح الاتنين. لحد ما تأكد، هتفضل تدخل
بإيميلك الحالي.»

Unchanged: every `account.delete.*` dialog key, the sign-out dialogs, and `sync:errors.needsConnection`
(reused for offline). `account.displayName` stays as the name row label.
