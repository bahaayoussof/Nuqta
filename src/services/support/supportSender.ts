import * as MailComposer from 'expo-mail-composer';
import { Linking, Platform } from 'react-native';

/** Where support messages go: the developer's own inbox. */
export const SUPPORT_EMAIL = 'baha2.youssef@gmail.com';

/** One support message, ready to send: the screen builds the words, the sender only delivers. */
export interface SupportDraft {
  subject: string;
  body: string;
  /** Local file URIs of the picked pictures, or empty. */
  imageUris: string[];
}

/**
 * - `sent`: the mail app says the user sent it (iOS only).
 * - `opened`: the mail app took the message; the user finishes sending there. Always the answer on
 *   Android, which cannot tell (spec 022 Finding 1).
 * - `openedWithoutImage`: only a plain mail link worked, so the picture is not attached.
 * - `cancelled`: the user closed the mail app without sending.
 * - `unavailable`: no mail app on the phone.
 */
export type SupportSendResult =
  'sent' | 'opened' | 'openedWithoutImage' | 'cancelled' | 'unavailable';

/**
 * Hands the message to the phone's mail app, prefilled; the user presses Send there. Kept apart
 * from the screen so an in-app sender (a server endpoint) can replace it without touching the UI.
 */
export async function sendSupportMessage(draft: SupportDraft): Promise<SupportSendResult> {
  if (await MailComposer.isAvailableAsync().catch(() => false)) {
    try {
      const { status } = await MailComposer.composeAsync({
        recipients: [SUPPORT_EMAIL],
        subject: draft.subject,
        body: draft.body,
        attachments: draft.imageUris.length > 0 ? draft.imageUris : undefined,
      });
      // Android's mail library answers "sent" as soon as the mail app, or the list of mail apps,
      // closes, even when the user only went back (MailComposerModule.kt, OnActivityResult). Only
      // iOS knows, so on Android the message stays in the form and the user is told to check.
      if (Platform.OS === 'android') return 'opened';
      if (status === MailComposer.MailComposerStatus.SENT) return 'sent';
      if (status === MailComposer.MailComposerStatus.CANCELLED) return 'cancelled';
      return 'opened';
    } catch {
      // Fall through to a plain mail link.
    }
  }
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
  try {
    await Linking.openURL(url);
    return draft.imageUris.length > 0 ? 'openedWithoutImage' : 'opened';
  } catch {
    return 'unavailable';
  }
}
