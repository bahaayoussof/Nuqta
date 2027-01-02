# Research: Help, About and the privacy policy screen

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** Reasons come from commits, pull requests and code comments. "None recorded" means no source names another option or a reason.

## 1. The phone's mail app sends the message

- **Decision**: The app opens an email that is ready, and the user sends it.
- **Rationale**: None recorded for choosing it.
- **Alternatives considered**: A sender inside the app, left for later (`7d99cf8`).

## 2. What the app adds to a message

- **Decision**: The app's version and Android's. #223 added the quick update, and shows Android's version as its owner knows it.
- **Rationale**: So a reply can match the build the user runs (`supportEmail.ts:15`).
- **Alternatives considered**: None recorded.

## 3. Up to five photos

- **Decision**: First one photo (`7d99cf8`), then up to five (`a96a1e3`).
- **Rationale**: None recorded.
- **Alternatives considered**: None recorded.

## 4. About is the way to help, the tour and the policy

- **Decision**: The three leave Settings (#148).
- **Rationale**: None recorded.
- **Alternatives considered**: A Help section in Settings, which is how it was before.

## 5. "Website" opens the site's front page

- **Decision**: The developer's front page, not Nuqta's own page on it (`src/lib/links.ts:1`).
- **Rationale**: None recorded. The comment says that it is on purpose.
- **Alternatives considered**: Nuqta's page.

## 6. The icon credit in a sheet

- **Decision**: The exact line stays behind "Icon credits", with a link to the licence (#119).
- **Rationale**: None recorded for the sheet. Spec 009 FR-014 asks for the line.
- **Alternatives considered**: The line on the page itself, as before.

## 7. The policy's text inside the app

- **Decision**: The whole text is part of the app. The published page stays the one that Google and Play link to.
- **Rationale**: The web page needed a connection (`0535423`).
- **Alternatives considered**: Opening the web page, as before.

## 8. What the two libraries do on Android

Read in `node_modules` on 2027-01-02, and not tried on a phone.

- **The mail library** answers "sent" whenever the mail app or the list of apps closes. It has no other answer on Android (Finding 1).
- **The photo picker** writes the original photo's details into the smaller copy. It opens Android's own picker, so no permission is asked for (Finding 2).

- **Rotation**: the picker draws the smaller copy from the photo as it is shown, and leaves the rotation mark out of the details it copies. So the copy should already be upright. This mattered only for DC-002, which the owner dropped on 2027-01-02.

## 9. Decided on 2027-01-02, built in #223

- **Decision**: DC-001 and DC-003 to DC-007 in the [spec](spec.md#decided-changes).
- **Rationale**: The owner's decisions. No reasons were recorded with them.
- **Alternatives considered**: The behaviour before it, which the Findings describe.
- **Already in the app and used for it**: the sheet of the other forms (`src/components/DiscardSheet.tsx`, `src/hooks/useLeaveGuard.ts`), the update number (`src/features/updates/runningUpdate.ts`), and Android's own version, which React Native gives as `Platform.constants.Release`.
