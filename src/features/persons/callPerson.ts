import { Linking } from 'react-native';

/**
 * Opens the device dialer with the person's stored phone (research R19, DA5). The app never
 * places the call itself. The stored phone is already `^\+?[0-9]{7,15}$`, so no escaping is
 * needed. Resolves `false` when no dialer can open (e.g. a device without telephony).
 */
export async function callPerson(phone: string): Promise<boolean> {
  try {
    await Linking.openURL(`tel:${phone}`);
    return true;
  } catch {
    return false;
  }
}
