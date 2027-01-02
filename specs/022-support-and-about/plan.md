# Implementation Plan: Help, About and the privacy policy screen

**Branch**: `feature/022-support-and-about` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/022-support-and-about/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It describes how the code works on `master` at `69b5e4c`, not work to be done. The follow-up at the end was done afterwards (#223), and the tables below describe the code after it. The choices behind the code are in [research.md](research.md).

## Summary

Three screens, and one small service that opens the mail app.

| Topic                        | How it works today                                                     | Where                                                                 |
| ---------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| The form                     | Kept only while it is open; closing it with something in it asks first | `src/app/(app)/support.tsx`, `DiscardSheet`, `useLeaveGuard`          |
| The email's words            | Built from the form, in the app's language                             | `src/features/support/supportEmail.ts`                                |
| Opening the mail app         | The mail library first, then a plain mail link, then "no mail app"     | `src/services/support/supportSender.ts`                               |
| Android's version            | As its owner knows it, such as 15                                      | `src/lib/phoneSystem.ts`                                              |
| The photos' copies           | Deleted when a photo is removed and when the form closes               | `src/features/support/pickedImages.ts`                                |
| The photos                   | The phone's picker; each photo is copied, made smaller, and attached   | `support.tsx`, `expo-image-picker`                                    |
| A notebook that doesn't open | Uses the same service with its own words                               | `src/features/startup/RecoveryActions.tsx`                            |
| About                        | The top part, two paragraphs, the links and the two numbers            | `src/app/(app)/about.tsx`, `src/features/settings/AboutHero.tsx`      |
| The links                    | Three fixed addresses                                                  | `src/lib/links.ts`                                                    |
| The two numbers              | The app's version, and the running update's number                     | `src/features/updates/runningUpdate.ts`                               |
| The policy                   | Its text is part of the app, in both languages                         | `src/app/(app)/privacy.tsx`, `src/features/settings/privacyPolicy.ts` |
| "Delete account"             | Deletes the copies of picked photos                                    | `src/services/backup/eraseDevice.ts`                                  |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58

**Primary Dependencies**: `expo-mail-composer` 58.0.4, `expo-image-picker` 58.0.10, `expo-clipboard`

**Storage**: None. Copies of picked photos are in the app's temporary files while the form is open.

**Testing**: Jest. The tests replace the mail library and, since #223, give Android's real answer, which is always "sent".

**Target Platform**: Android 7 and later

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`)

**Performance Goals**: None recorded

**Constraints**: No server. The app can't know whether an email was sent.

**Scale/Scope**: 3 screens, 1 service, up to 5 photos in a message

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact, and again after the documents below were written. The result was the same._

| Principle               | Status                | Notes                                                                                                                                                                               |
| ----------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Partly met when built | About and the credit had spec 010. The help form, the policy screen and today's About had none.                                                                                     |
| II. Simplicity          | Met                   | It uses the phone's mail app, picker and share sheet.                                                                                                                               |
| III. Domain Correctness | Not applicable        | It doesn't touch money or records.                                                                                                                                                  |
| IV. Security            | Met                   | Nothing leaves without the user, and the policy names all of it since #223. A photo's hidden details stay by the owner's choice (Finding 2), so the policy names them too (DC-003). |
| V. Design System        | Met                   | It uses the shared form, sheet, button and toast.                                                                                                                                   |
| VI. Arabic/RTL          | Met                   | Every text is in both languages. The credit stays left to right.                                                                                                                    |
| VII. Tests              | Met                   | The form, the email, About and the policy have tests. Each fix of #223 in the form and the email has one too.                                                                       |
| VIII. Boundaries        | Met                   | The mail app is reached through one service.                                                                                                                                        |
| IX. Scope               | Met                   | No server and no third-party service.                                                                                                                                               |
| X. Agent Safety         | Met for this document | Documentation only.                                                                                                                                                                 |

## Project Structure

### Documentation (this feature)

```text
specs/022-support-and-about/
├── spec.md
├── plan.md                       # this file
├── research.md                   # the choices and their sources
├── data-model.md                 # what a message holds, and the answers of the mail app
├── quickstart.md                 # how to check it
├── checklists/requirements.md    # the spec's own quality check
├── checklists/support.md         # for the reviewer
└── tasks.md
```

There is no `contracts/` folder: the email's content is in the spec and in [data-model.md](data-model.md).

### Source Code (repository root)

```text
src/app/(app)/{support,about,privacy}.tsx      # the three screens
src/features/support/supportEmail.ts           # the email's words, and the text to copy
src/features/support/pickedImages.ts           # deletes the copies of picked photos
src/lib/phoneSystem.ts                         # Android's own version
src/services/support/supportSender.ts          # opens the mail app
src/features/settings/AboutHero.tsx            # the top of About
src/features/settings/privacyPolicy.ts         # the policy's text
src/features/settings/privacyPolicyTypes.ts    # its parts, and the published address
src/lib/links.ts
src/i18n/locales/{ar,en}/settings.json         # the texts, under `support`, `about` and `privacy`
src/i18n/locales/{ar,en}/backup.json           # the other email, under `store`

tests/unit/support/, tests/integration/support/
tests/integration/settings/{about-update,settings-screen,privacy-screen}.test.tsx
tests/unit/settings/privacyPolicy.test.ts
tests/integration/start/store-status.test.tsx
```

**Structure Decision**: The screen builds the words and the service only opens the mail app, so that an in-app sender can replace it later (`7d99cf8`).

## Complexity Tracking

| Deviation                              | Why it exists   | Simpler alternative           |
| -------------------------------------- | --------------- | ----------------------------- |
| Principle I: help built without a spec | No reason found | None now; spec 022 records it |

## Follow-up

These are the owner's decisions of 2027-01-02. The tasks are in [tasks.md](tasks.md).

- **Done in #223**: Findings 1 and 3 to 7 (DC-001 and DC-003 to DC-007), all without native code. Finding 2 would have needed `expo-image-manipulator` and a new APK, so the owner dropped DC-002 on 2027-01-02.
- **The policy page on the website**: a separate change.
- **For the tester**: one real message with a picture, one try with no internet, and one on a phone with no mail app.

Finding 8 was done with the spec, in `specs/010-settings-screen/`.
