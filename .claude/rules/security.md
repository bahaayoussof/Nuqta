# Security and privacy

The app holds names, phone numbers, notes and money about people who never agreed to be in it. The
authority is constitution Principle IV.

## Secrets

- MUST NOT commit tokens, keys, keystores, `.env*` files (except `.env.example`) or
  `credentials.json`. Build secrets live in EAS environment variables and GitHub repository secrets.
- MUST NOT put a client secret or any privileged credential in the app. The Sentry DSN
  (`src/services/diagnostics/sentry.ts`) and the Google web client ID
  (`src/services/backup/googleAuth.ts`) are public by design; each stays in that one place.
- `.claude/settings.local.json`, `.mcp.json` and `.local/` are personal and stay out of Git. Shared
  settings go in `.claude/settings.json`, with no machine paths or personal permissions.

## User data

- Records MUST NOT leave the phone except through the user's own Drive backup or something the user
  sends or exports. MUST NOT add analytics, a server or another third-party service without an
  approved spec.
- MUST NOT put record contents (names, phones, amounts, notes) in an error message, a log, a
  breadcrumb or a Sentry field. Errors carry codes. `scrubSentryEvent` cannot recognise a name, so
  it is not a safety net.
- Sentry is for errors only: no tracing, replay, logs or `setUser`.
- Report unexpected failures with `reportError(scope, error)`. Don't report expected ones (offline,
  Drive full, permission refused). Wrap any other console output in `__DEV__`.
- A change to what is collected, stored or sent MUST update
  `src/features/settings/privacyPolicy.ts` in the same change.

## Google access

- Backup uses the `drive.file` scope, plus `userinfo.email` and `userinfo.profile`. A new scope needs
  a constitution amendment.
- Access tokens stay in memory: never in AsyncStorage, SecureStore, SQLite or a log.
- The linked account and Drive ids go in `expo-secure-store`, through
  `src/services/backup/deviceState.ts`.
