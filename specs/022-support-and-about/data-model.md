# Data Model: Help, About and the privacy policy screen

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

Nothing is saved in the notebook, in the phone's small storage or in a backup.

## A support message

| Part           | Rule                                                           |
| -------------- | -------------------------------------------------------------- |
| To             | The developer's address, which the policy also shows           |
| Subject        | "Nuqta: Question from NAME", or "Nuqta: Question" with no name |
| Name           | Optional. Its line is left out when it is empty                |
| Type           | "Complaint" or "Question"                                      |
| Message        | Required. Spaces at its ends are removed                       |
| Last two lines | "App version: 1.2.0" and "Phone: Android 35"                   |
| Photos         | 0 to 5 images, made smaller                                    |

The words follow the app's language. The email from the screen of a notebook that doesn't open has its own subject, and holds the state, the app's version and the Android number.

## What the form does with the mail app's answer

| Answer                | When it happens on Android                              | The form                                                      |
| --------------------- | ------------------------------------------------------- | ------------------------------------------------------------- |
| sent                  | Every time the mail app or the list of apps closes      | Says "sent", clears the message and the photos (Finding 1)    |
| opened                | A plain mail link opened instead, with no photos picked | Keeps everything, and says "If you sent the message…"         |
| opened without photos | The same, with photos picked                            | Keeps everything, and says to add the picture there           |
| cancelled             | Never                                                   | Would say nothing and keep everything                         |
| unavailable           | Nothing can open an email                               | Shows the address with "Copy the email", and keeps everything |

The type and the name stay in every case.

DC-001 changes the first row: on Android it will act like "opened". DC-007 changes the last two lines of the message, and DC-004 what the copy button copies.
