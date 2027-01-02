# Data Model: Help, About and the privacy policy screen

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

Nothing is saved in the notebook, in the phone's small storage or in a backup.

## A support message

| Part             | Rule                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| To               | The developer's address, which the policy also shows                                                                      |
| Subject          | "Nuqta: Question from NAME", or "Nuqta: Question" with no name                                                            |
| Name             | Optional. Its line is left out when it is empty                                                                           |
| Type             | "Complaint" or "Question"                                                                                                 |
| Message          | Required. Spaces at its ends are removed                                                                                  |
| Last three lines | "App version: 1.2.0", "Update: 1.2.0.1" with the first 8 characters of its id, or "Update: none", and "Phone: Android 15" |
| Photos           | 0 to 5 images, made smaller                                                                                               |

The words follow the app's language. The email from the screen of a notebook that doesn't open has its own subject, and holds the state, the app's version and the Android version.

## What the form does with the mail app's answer

| Answer                | When it happens on Android                                                                            | The form                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| opened                | Every time the mail app or the list of apps closes, or a plain mail link opened with no photos picked | Keeps everything, and says "If you sent the message…"           |
| opened without photos | The same, with photos picked                                                                          | Keeps everything, and says to add the picture there             |
| cancelled             | Never                                                                                                 | Would say nothing and keep everything                           |
| unavailable           | Nothing can open an email                                                                             | Shows the address with "Copy the message", and keeps everything |

The type and the name stay in every case.

The mail library itself answers "sent" on Android whenever the mail app closes. The app turns that into "opened" (DC-001). Only iOS, which the app isn't released on, would keep "sent" and clear the form.

"Copy the message" copies "To:" with the address, "Subject:" with the subject, and the whole text (DC-004).

## The app's copies of the photos

| Event                                 | The copies          |
| ------------------------------------- | ------------------- |
| A photo is removed from the form      | Its copy is deleted |
| The user comes back from the mail app | They stay           |
| The form closes, or "Delete account"  | All are deleted     |
