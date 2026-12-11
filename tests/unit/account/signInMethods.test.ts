import { editCapabilities, isolateLtr, signInMethodsOf } from '@/features/account/signInMethods';

/** 012 T008 — sign-in methods, the PR 1 EditCapabilities table, and LTR isolation. */

const user = (providers: string[], appProviders?: string[]) =>
  ({
    identities: providers.map((provider) => ({ provider })),
    app_metadata: appProviders ? { providers: appProviders } : {},
  }) as never;

describe('signInMethodsOf', () => {
  it('reads identities, ordered google → email, de-duplicated', () => {
    expect(signInMethodsOf(user(['email', 'google', 'email']))).toEqual(['google', 'email']);
    expect(signInMethodsOf(user(['email']))).toEqual(['email']);
  });

  it('falls back to app_metadata.providers when there are no identities', () => {
    expect(signInMethodsOf(user([], ['google']))).toEqual(['google']);
  });

  it('ignores unknown providers and returns [] without a user', () => {
    expect(signInMethodsOf(user(['apple']))).toEqual([]);
    expect(signInMethodsOf(null)).toEqual([]);
  });
});

describe('editCapabilities', () => {
  it("['email']: name pencil, email pencil, password chip", () => {
    expect(editCapabilities(['email'])).toEqual({
      name: { kind: 'edit' },
      email: { kind: 'edit' },
      password: { kind: 'edit' },
      methodKey: 'account.signInMethod.email',
    });
  });

  it("['google']: email and password locked with their reasons", () => {
    expect(editCapabilities(['google'])).toEqual({
      name: { kind: 'edit' },
      email: { kind: 'locked', reasonKey: 'account.locked.emailGoogle' },
      password: { kind: 'locked', reasonKey: 'account.locked.passwordGoogle' },
      methodKey: 'account.signInMethod.google',
    });
  });

  it("['google','email']: email locked (Google), password chip, both methods", () => {
    expect(editCapabilities(['google', 'email'])).toEqual({
      name: { kind: 'edit' },
      email: { kind: 'locked', reasonKey: 'account.locked.emailGoogle' },
      password: { kind: 'edit' },
      methodKey: 'account.signInMethod.both',
    });
  });

  it('[] (unknown): only the name pencil, no reasons', () => {
    expect(editCapabilities([])).toEqual({
      name: { kind: 'edit' },
      email: { kind: 'none' },
      password: { kind: 'none' },
      methodKey: 'account.signInMethod.unknown',
    });
  });
});

describe('isolateLtr', () => {
  it('wraps in LRI … PDI and keeps the text', () => {
    expect(isolateLtr('name@example.com')).toBe('⁦name@example.com⁩');
  });
});
