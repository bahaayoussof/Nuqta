# Quickstart: checking help, About and the policy

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** A guide for checking that the shipped feature works. It is not a record of a test.

## Automated tests

```sh
npx jest tests/unit/support tests/integration/support tests/integration/settings tests/unit/settings tests/integration/start/store-status
```

Expected: every test passes.

## For the tester, on a phone

Nobody has done steps 1 to 3 yet: the tests so far stopped when the mail app opened. Use a made-up name and message, and a photo with nobody in it. Step 1 sends a real email to the support address.

1. **One real message with a picture**: in About tap "Contact", write a message, add a photo and tap "Continue in mail". Expected: the mail app has the address, the subject, the text and the photo. Send it. Expected: it arrives, with the photo.
2. **No internet**: turn it off and do the same. Expected: the mail app keeps the email, and sends it once the internet is back.
3. **No mail app**: on a phone with none, tap "Continue in mail". Expected: a sheet with the address and "Copy the message", and the text still in the form. Copy it and paste it somewhere: the address, the subject and the whole message are there.
4. **Go back without sending**: leave the mail app without sending. Expected: "If you sent the message…", with the text and the photos still there. Close the form. Expected: a sheet asks first.
5. **Photos**: add 5. Expected: the add tile is gone. Remove one. Expected: it returns.
6. **Hidden details and rotation**: send a photo taken sideways with the place turned on, and look at it on the other side. Expected: the date and the camera are in its details; note whether the place is (Finding 2). DC-002 was dropped on 2027-01-02, so the details stay: the step only shows what the policy names, and the tester's prompt leaves it out.
7. **About**: tap "Share Nuqta", "Website", "Icon credits" and its licence. Hold the two numbers and paste them. Expected: the version, the update number and the update's id.
8. **The policy with no internet**: open it in Arabic and in English. Expected: all of it shows. Turn the internet on and tap the last line. Expected: the published page.
