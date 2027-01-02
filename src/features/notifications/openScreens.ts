/**
 * Whether going to Home would close a screen that holds something typed. Home sits at the bottom of
 * the app's stack, so a tap on "new version" goes back to it and closes what is above, instead of
 * putting a second Home on top (spec 020, Finding 6).
 */

interface StateLike {
  routes: readonly { name: string; state?: unknown }[];
}

/**
 * The screens of the app's stack (src/app/(app)) that only show things. Any other may hold typed
 * text or a half-done import, a new screen included until it is added here.
 */
const ONLY_SHOWS: ReadonlySet<string> = new Set([
  '(tabs)',
  'about',
  'backup',
  'privacy',
  'occasion/[id]/index',
  'person/[id]/index',
  'transaction/[id]/index',
]);

function appStack(state: StateLike | undefined): StateLike | null {
  for (const route of state?.routes ?? []) {
    const inner = route.state as StateLike | undefined;
    if (route.name === '(app)') return inner ?? null;
    const found = appStack(inner);
    if (found) return found;
  }
  return null;
}

/** `state` is the whole app's navigation state; before there is one, nothing is open. */
export function nothingTypedIsOpen(state: StateLike | undefined): boolean {
  return appStack(state)?.routes.every((route) => ONLY_SHOWS.has(route.name)) ?? true;
}
