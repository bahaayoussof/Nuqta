import { MutationObserver, QueryClient, QueryObserver } from '@tanstack/react-query';
import { createFormControl } from 'react-hook-form';

import { resolveRouteGuardDestination } from '@/features/auth/routeGuard';
import { signInFormOptions, type SignInValues } from '@/features/auth/schemas';
import {
  authSessionQueryOptions,
  passwordSignInMutationOptions,
  selectAuthState,
} from '@/features/auth/useAuth';

import { emailUser, fake } from '../../helpers/fakeAuthBackend';

/**
 * T044 — email/password sign-in into the existing profile (spec.md US3, FR-003/FR-006), against
 * Jest mocks per ADR-020: the sign-in form's real React Hook Form pipeline, the mutation behind
 * the screen and the route guard, no rendered screen.
 */

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: jest.requireActual('../../helpers/fakeAuthBackend').fake.supabase,
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const user = emailUser({ id: 'user-3', email: 'back@example.com', displayName: 'Form Name' });

const existingProfile = {
  id: 'user-3',
  email: 'back@example.com',
  display_name: 'Name Changed Later',
  locale: 'en',
  theme: 'dark',
  currency: 'EGP',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-02-01T00:00:00Z',
};

async function signedOutClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  fake.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  await client.fetchQuery(authSessionQueryOptions);
  return client;
}

function guardDestination(client: QueryClient) {
  const { loading, session, error } = selectAuthState(
    new QueryObserver(client, authSessionQueryOptions).getCurrentResult(),
  );
  return resolveRouteGuardDestination(loading, Boolean(session), Boolean(error));
}

async function submit(client: QueryClient, values: SignInValues) {
  const form = createFormControl<SignInValues>(signInFormOptions);
  for (const [name, value] of Object.entries(values)) {
    form.setValue(name as keyof SignInValues, value);
  }
  const mutation = new MutationObserver(client, passwordSignInMutationOptions(client));
  // A rejected sign-in is the mutation's error state, as on the screen; it must not fail the submit.
  await form.handleSubmit((parsed) => mutation.mutate(parsed).catch(() => undefined))();
  return form;
}

beforeEach(() => {
  fake.reset();
  fake.passwordAccounts.set('back@example.com', { password: 'secret1', user });
  fake.rows.set('user-3', { ...existingProfile });
});

describe('email/password sign-in (T044)', () => {
  it('correct credentials → existing profile, unchanged → guard moves into the app', async () => {
    const client = await signedOutClient();
    expect(guardDestination(client)).toBe('auth');

    await submit(client, { email: ' back@example.com ', password: 'secret1' });

    expect(fake.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'back@example.com',
      password: 'secret1',
    });
    expect(guardDestination(client)).toBe('app');
    const { profile } = selectAuthState(
      new QueryObserver(client, authSessionQueryOptions).getCurrentResult(),
    );
    expect(profile).toMatchObject({ id: 'user-3', displayName: 'Name Changed Later', locale: 'en' });
    expect(fake.rows.size).toBe(1);
    expect(fake.rows.get('user-3')).toEqual(existingProfile);
    // The sign-in result is used as-is: no second backend session check.
    expect(fake.auth.getSession).toHaveBeenCalledTimes(1);
  });

  it('a confirmed account without a profile row gets one from its sign-up name', async () => {
    fake.rows.clear();
    const client = await signedOutClient();

    await submit(client, { email: 'back@example.com', password: 'secret1' });

    expect(guardDestination(client)).toBe('app');
    expect(fake.rows.get('user-3')).toMatchObject({ display_name: 'Form Name', locale: 'ar' });
  });

  it.each([
    [{ email: '', password: 'secret1' }, 'email', 'signIn.errors.emailRequired'],
    [{ email: 'not-an-email', password: 'secret1' }, 'email', 'signIn.errors.emailInvalid'],
    [{ email: 'back@example.com', password: '' }, 'password', 'signIn.errors.passwordRequired'],
  ] as const)('invalid form %j → inline %s error, no request', async (values, field, key) => {
    const client = await signedOutClient();

    const form = await submit(client, values);

    expect(form.getFieldState(field).error?.message).toBe(key);
    expect(fake.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('any non-empty password is submitted: the server, not the form, judges it', async () => {
    const client = await signedOutClient();

    const form = await submit(client, { email: 'back@example.com', password: 'a' });

    expect(form.getFieldState('password').error).toBeUndefined();
    expect(fake.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });
});
