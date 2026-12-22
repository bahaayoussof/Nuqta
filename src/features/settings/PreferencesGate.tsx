import type { ReactNode } from 'react';

import { useAppLock } from '@/features/appLock/useAppLock';

import { useAppearance } from './useAppearance';
import { useLanguage } from './useLanguage';

/**
 * Applies the stored appearance and language before the first screen draws (010 research R3,
 * 011 research R4); the launch screen stays up meanwhile. The app lock choice is read here too, so
 * a locked app opens on its lock screen, never on a frame of amounts.
 */
export function PreferencesGate({ children }: { children: ReactNode }) {
  const appearance = useAppearance();
  const language = useLanguage();
  const appLock = useAppLock();
  return appearance.isPending || language.isPending || appLock.isPending ? null : children;
}
