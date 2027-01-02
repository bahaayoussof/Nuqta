import { Platform } from 'react-native';

/**
 * The phone's system as its owner knows it (spec 022 DC-007): "Android 15", not Android's internal
 * API level (35), which `Platform.Version` gives. Falls back to that level if the release is missing.
 */
export function phoneSystem(): { os: string; version: string } {
  if (Platform.OS === 'ios') return { os: 'iOS', version: String(Platform.Version) };
  const release = (Platform.constants as { Release?: unknown } | undefined)?.Release;
  return {
    os: 'Android',
    version:
      typeof release === 'string' && release.trim() ? release.trim() : String(Platform.Version),
  };
}
