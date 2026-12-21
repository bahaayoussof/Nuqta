// Whether the phone has a network with internet access, from the OS network state — the
// NuqtaAppUpdater native module (ConnectivityManager + NET_CAPABILITY_INTERNET; not VALIDATED,
// which a VPN or private DNS can keep off while the internet works). No network
// request is fired to test it, and no new dependency: expo-network is not installed, and
// @react-native-community/netinfo sits in node_modules only as an extraneous package.
//
// True when the module is absent (Expo Go, Jest, an APK built before this landed): the app
// behaves as it did before, and a failed request still reports 'offline' the old way. A native
// rebuild is needed before a real phone reports false.
import { NuqtaAppUpdater } from '../../../modules/app-updater';

export function isDeviceOnline(): boolean {
  if (!NuqtaAppUpdater) return true;
  try {
    return NuqtaAppUpdater.isOnline();
  } catch {
    return true;
  }
}
