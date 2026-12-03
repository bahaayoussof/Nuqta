import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { forgetSignedInUser, signOutAndClearCache } from '@/features/auth/useAuth';
import {
  type AccountStore,
  currentStoreOrNull,
  removeAccountStore,
  type StoreStatus,
} from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

/** T046 (contracts/ui-states.md §User sign-out, D2). `choose`: nothing unsynchronized. */
export type SignOutStep =
  | { kind: 'closed' }
  | { kind: 'choose' }
  | { kind: 'pending'; n: number; blocked: number }
  | { kind: 'confirmDelete'; n: number };

export const stepFor = (s: StoreStatus): SignOutStep =>
  s.unsynchronized === 0
    ? { kind: 'choose' }
    : { kind: 'pending', n: s.unsynchronized, blocked: s.blocked };

const PAUSE_NOTE = {
  auth_required: 'status.signInRequired',
  deletion_pending: 'deletion.pending',
  account_deleted: 'deletion.localOnly',
} as const;

/**
 * Sync now: tries once, then re-counts. It never proceeds and never removes anything, whatever the
 * count; a paused store cannot confirm anything, so it only says why. `note` is a `sync` copy key.
 */
export async function syncNowStep(
  store: AccountStore,
  syncUntilIdle: () => Promise<void>,
): Promise<{ step: SignOutStep; note: string | null }> {
  const before = await store.status();
  if (before.paused) return { step: stepFor(before), note: PAUSE_NOTE[before.paused] };
  await syncUntilIdle();
  const after = await store.status();
  const offline = after.lastError === 'network' || after.lastError === 'timeout';
  return {
    step: stepFor(after),
    note: after.unsynchronized > 0 && offline ? 'errors.needsConnection' : null,
  };
}

export function useSignOutFlow() {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<SignOutStep>({ kind: 'closed' });
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<'sync' | 'keep' | 'remove' | null>(null);

  const during = async (what: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(what);
    try {
      await work();
    } finally {
      setBusy(null);
    }
  };
  const close = () => {
    setStep({ kind: 'closed' });
    setNote(null);
  };

  return {
    step,
    note,
    busy,
    close,
    start: async () => {
      setNote(null);
      const store = currentStoreOrNull();
      if (store) setStep(stepFor(await store.status()));
      else await signOutAndClearCache(queryClient);
    },
    syncNow: () =>
      during('sync', async () => {
        const store = currentStoreOrNull();
        if (!store) return;
        const next = await syncNowStep(store, () => syncEngine.syncUntilIdle());
        setStep(next.step);
        setNote(next.note);
      }),
    keep: () =>
      during('keep', async () => {
        await signOutAndClearCache(queryClient);
        close();
      }),
    askRemove: (n: number) => setStep({ kind: 'confirmDelete', n }),
    remove: () =>
      during('remove', async () => {
        const store = currentStoreOrNull();
        syncEngine.stop();
        if (store) await removeAccountStore(store.userId, { signOut: true });
        forgetSignedInUser(queryClient);
        close();
      }),
  };
}
