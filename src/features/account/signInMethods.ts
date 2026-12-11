import type { User } from '@supabase/supabase-js';

/**
 * 012 Account rules (data-model.md §AccountDetails / §EditCapabilities, research R5/R6). Pure: no
 * React, no Supabase calls.
 */

export type SignInMethod = 'google' | 'email';

const ORDER: SignInMethod[] = ['google', 'email'];

const isMethod = (value: unknown): value is SignInMethod => value === 'google' || value === 'email';

/**
 * The account's sign-in methods from the provider's user: `identities[].provider`, falling back to
 * `app_metadata.providers`. De-duplicated, ordered google → email; `[]` without a user.
 */
export function signInMethodsOf(
  user: Pick<User, 'identities' | 'app_metadata'> | null | undefined,
) {
  if (!user) return [];
  const fromIdentities = (user.identities ?? []).map((identity) => identity.provider);
  const raw: unknown[] = fromIdentities.length
    ? fromIdentities
    : ((user.app_metadata?.providers as unknown[] | undefined) ?? []);
  return ORDER.filter((method) => raw.some((value) => isMethod(value) && value === method));
}

/** How a card row's trailing area behaves. `reasonKey` is an `auth` namespace key. */
export type RowAccess =
  | { kind: 'edit' }
  | { kind: 'locked'; reasonKey: 'account.locked.emailGoogle' | 'account.locked.passwordGoogle' }
  | { kind: 'none' };

export interface EditCapabilities {
  name: RowAccess;
  email: RowAccess;
  password: RowAccess;
  /** One whole translated string per case, never concatenated (spec FR-006, defect 3). */
  methodKey:
    | 'account.signInMethod.google'
    | 'account.signInMethod.email'
    | 'account.signInMethod.both'
    | 'account.signInMethod.unknown';
}

/**
 * data-model.md §EditCapabilities (FR-014): the email is editable only when email/password is the
 * account's only sign-in method; any Google identity locks it with its reason; unknown methods
 * (offline, no user) show neither.
 */
export function editCapabilities(methods: readonly SignInMethod[]): EditCapabilities {
  const google = methods.includes('google');
  const email = methods.includes('email');
  return {
    name: { kind: 'edit' },
    email: google
      ? { kind: 'locked', reasonKey: 'account.locked.emailGoogle' }
      : email
        ? { kind: 'edit' }
        : { kind: 'none' },
    password: email
      ? { kind: 'edit' }
      : google
        ? { kind: 'locked', reasonKey: 'account.locked.passwordGoogle' }
        : { kind: 'none' },
    methodKey:
      google && email
        ? 'account.signInMethod.both'
        : google
          ? 'account.signInMethod.google'
          : email
            ? 'account.signInMethod.email'
            : 'account.signInMethod.unknown',
  };
}

/**
 * Keeps an email's left-to-right character order inside any paragraph (spec FR-005, defect 2):
 * U+2066 LEFT-TO-RIGHT ISOLATE … U+2069 POP DIRECTIONAL ISOLATE.
 */
export const isolateLtr = (text: string) => `⁦${text}⁩`;
