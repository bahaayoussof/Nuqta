import type { ReactNode } from 'react';

import { useAppearance } from './useAppearance';
import { useLanguage } from './useLanguage';

/**
 * Applies the stored appearance and language before the first screen draws (010 research R3,
 * 011 research R4); the launch screen stays up meanwhile.
 */
export function PreferencesGate({ children }: { children: ReactNode }) {
  const appearance = useAppearance();
  const language = useLanguage();
  return appearance.isPending || language.isPending ? null : children;
}
