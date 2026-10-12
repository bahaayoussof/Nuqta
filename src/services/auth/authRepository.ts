import type { Profile } from '@/types/auth';

import { supabase } from './supabaseClient';

/**
 * The only module permitted to call `supabase.auth.*` or touch `profiles` directly
 * (contracts/auth-service.md, Constitution Principle VIII). Feature hooks and UI never import
 * `supabaseClient` themselves.
 *
 * This phase implements `getSession()` and `signOut()` only — the method-agnostic session check
 * (FR-008) and local-only sign-out (FR-009/FR-010) needed by the Foundational route guard.
 * `signInWithGoogle`, `signUpWithPassword`, `signInWithPassword`, password-reset, and
 * `deleteAccount` are added by their respective user-story phases (US1–US4, US7).
 */

interface ProfileRow {
  id: string;
  email: string;
  display_name: string;
  locale: Profile['locale'];
  theme: Profile['theme'];
  currency: string;
  created_at: string;
  updated_at: string;
}

function mapProfileRow(row: ProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    locale: row.locale,
    theme: row.theme,
    currency: row.currency,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, display_name, locale, theme, currency, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? mapProfileRow(data as ProfileRow) : null;
}

export interface SessionResult {
  session: NonNullable<Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']>;
  profile: Profile;
}

/**
 * App-open validity check (FR-008): returns the locally-persisted session if Supabase still
 * considers it valid, together with the caller's profile, or `null` for signed-out/invalid.
 * Method-agnostic — works the same whether the session came from Google or email/password.
 */
export async function getSession(): Promise<SessionResult | null> {
  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session) {
    return null;
  }

  const profile = await fetchProfile(data.session.user.id);

  if (!profile) {
    // A session without a profile row is not a valid authenticated state for this app
    // (every user story creates the profile as part of establishing the session).
    return null;
  }

  return { session: data.session, profile };
}

/** Ends the local session only — other devices' sessions are untouched (FR-009). */
export async function signOut(): Promise<{ success: boolean }> {
  const { error } = await supabase.auth.signOut();
  return { success: !error };
}
