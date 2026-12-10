import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';

/**
 * Appearance choice on this phone only (010 FR-007–FR-009, research R1–R2, data-model §1).
 * Stored in AsyncStorage, applied app-wide through RN `Appearance.setColorScheme`.
 * The server `profiles.theme` field is not used.
 */
export type AppearanceChoice = 'system' | 'light' | 'dark';

export const APPEARANCE_KEY = 'nuqta.appearance';

/** Missing, unreadable or unknown value → 'system'. */
export function parseAppearance(raw: string | null): AppearanceChoice {
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
}

export function toColorScheme(choice: AppearanceChoice): 'light' | 'dark' | 'unspecified' {
  return choice === 'system' ? 'unspecified' : choice;
}

/** Reads the stored choice and applies it. Never rejects: a read error applies 'system'. */
export async function loadAppearance(): Promise<AppearanceChoice> {
  let choice: AppearanceChoice = 'system';
  try {
    choice = parseAppearance(await AsyncStorage.getItem(APPEARANCE_KEY));
  } catch {
    // Unreadable → follow the phone.
  }
  Appearance.setColorScheme(toColorScheme(choice));
  return choice;
}

/** Applies first, then saves. A failed save is logged in dev only, never thrown. */
export async function saveAppearance(choice: AppearanceChoice): Promise<void> {
  Appearance.setColorScheme(toColorScheme(choice));
  try {
    await AsyncStorage.setItem(APPEARANCE_KEY, choice);
  } catch (error) {
    if (__DEV__) console.warn('saveAppearance failed', error);
  }
}
