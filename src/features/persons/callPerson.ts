import { Linking } from 'react-native';

const DIALABLE = /^\+?[0-9]{7,15}$/;

/**
 * Opens the device dialer with the person's stored phone (research R19, DA5). The app never
 * places the call itself. A phone typed in the app is already `^\+?[0-9]{7,15}$`; one from
 * elsewhere (a backup, a merge, an older build) is checked here. Resolves `false` when no dialer
 * can open (e.g. a device without telephony) or the phone is not a plain number.
 */
export async function callPerson(phone: string): Promise<boolean> {
  // A phone from a backup or a merge is not checked on the way in: check it here, so only a
  // plain number ever reaches the dialer (review Dec 23, item 15).
  // Spaces, dashes, dots and brackets an older build may have kept are dropped first.
  const number = phone.replace(/[\s\-().]/g, '');
  if (!DIALABLE.test(number)) return false;
  try {
    await Linking.openURL(`tel:${number}`);
    return true;
  } catch {
    return false;
  }
}
