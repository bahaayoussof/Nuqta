# Quickstart: checking crash reporting

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** A guide for checking that the shipped feature works. It is not a record of a test. What is known about phone tests is in [tasks.md](tasks.md).

## Automated tests

```sh
npx jest tests/unit/diagnostics tests/unit/settings/privacyPolicy tests/unit/components/errorScreen tests/unit/updates/devApp
```

Expected: every test passes. Sentry is simulated, so these tests don't show what the Android side sends.

## Without causing anything

1. **The published page**: open <https://bahaa.qzz.io/nuqta/privacy/>. Expected: it describes crash reports as the app does. Today it doesn't (Finding 1).
2. **The policy in the app**: read "Crash reports and updates" in both languages, against [contracts/sentry-report.md](contracts/sentry-report.md).
3. **The source map upload**: open the last run of the "OTA update" workflow. Expected: its last step uploaded the maps, with no warning.

## In Sentry, for a released version

Use sample people and amounts only. Never copy a report's contents into the repository.

4. **One phone, one id**: open the released app, reinstall it and open it again. Expected: Sentry counts one phone for that version.
5. **A real report**: open the first report from 1.1.0 or 1.2.0 when it arrives. Expected: a real file name and line, no name or amount, and no taps if it comes from 1.2.0.1. This answers Open question 2.

There is no button that causes a crash. To cause one on purpose, use a test build that reports to another Sentry project (`EXPO_PUBLIC_SENTRY_DSN`) and has its own error added. It must be a release build with the real app id, because Sentry doesn't start in the others. Don't release it.

## Known problems

Today these end badly (spec, [Findings](spec.md#findings)):

- **Finding 1**: the published page (step 1).

## Fixed, not tried on a phone

Fixed in #217 (spec, [Findings](spec.md#findings)):

6. **Nuqta Dev is silent**: open Nuqta Dev with this fix, then look at Sentry's list of releases. Expected: no new visit from `com.nuqta.app.dev`.
7. **Delete account with a report waiting**: cause a report with no connection, use "Delete account", then connect. Expected: the report never arrives.
