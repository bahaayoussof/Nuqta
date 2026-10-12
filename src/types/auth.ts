import type { Session as SupabaseSession } from '@supabase/supabase-js';

/** Wraps the Supabase session per contracts/auth-service.md — no separate app-level session shape. */
export type Session = SupabaseSession;

export type Locale = 'ar' | 'en';
export type ThemePreference = 'light' | 'dark' | 'system';

/** Mirrors the `profiles` table per data-model.md. */
export interface Profile {
  id: string;
  email: string;
  displayName: string;
  locale: Locale;
  theme: ThemePreference;
  currency: string;
  createdAt: string;
  updatedAt: string;
}
