import { requireOptionalNativeModule } from 'expo';

/**
 * The name Android itself shows for a picked folder. A folder's address doesn't always hold it
 * (the Downloads app only numbers its folders), and expo-file-system reads names from the address.
 */
export type NuqtaFolderNameNative = {
  /** `null` when Android gives none, or the app may no longer read the folder. */
  displayName(folderUri: string): string | null;
};

/** Null in Expo Go, on iOS/web and in Jest: the module exists only in a dev or release build. */
export const NuqtaFolderName =
  requireOptionalNativeModule<NuqtaFolderNameNative>('NuqtaFolderName');
