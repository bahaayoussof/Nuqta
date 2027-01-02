import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { IconWords } from '@/components/IconWords';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';
import { dueWarning, warningFor } from '@/services/backup/backupHealth';
import {
  getBackupState,
  hasUnsavedChanges,
  markWarningShown,
  nextRetryDelayMs,
  retryFailedBackup,
} from '@/services/backup/backupService';
import { isDeviceOnline } from '@/services/backup/connectivity';

import { backupWarningText } from './backupStatusText';
import { backupStateKey, useBackupState } from './useBackup';

/**
 * Home's backup warning: shown when backups start failing, again after 7 and 30 days, never on
 * every launch (it counts as seen once shown). Gone as soon as a backup succeeds, or once tapped;
 * the tap opens the Account screen when Google has to be asked (Drive permission, a new sign-in),
 * where the button is, and otherwise Settings, whose first row is the backup row. Before it
 * shows, a failure that clears by itself (no internet) is tried once more: it shows only when that
 * try fails too, so a backup that failed as the app left the screen never warns on a working
 * connection. It shows only while this device holds data Drive doesn't have yet.
 *
 * Offline is normal for an offline-first app, so it never gets a banner: the backup screen's
 * status line still says so, and the retry below still runs when the connection is back. The
 * retry is not tied to a banner showing: a failure that clears by itself is tried again after
 * the backoff delay (a minute, then five), and while offline the component polls the connection
 * every five minutes (one OS network-state read, no network) until it is back. Coming back to the
 * app starts those waits over (`retryOnReturn`).
 */
export function BackupWarning() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: state, dataUpdatedAt } = useBackupState();
  const [shown, setShown] = useState(false);
  /** "Sign in again" was tapped: gone for this run, back at the next start if nothing changed. */
  const [signInSeen, setSignInSeen] = useState(false);
  const marking = useRef(false);
  /** The failure last looked at: each one is weighed once, never in a loop of re-reads. */
  const checked = useRef<string | null>(null);
  /** Bumped after every retry tick, so the next wait is scheduled even when nothing changed. */
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!state || shown || marking.current) return;
    const failure = `${state.lastError}|${state.lastAttemptAt}|${state.failingSince}|${state.warningsShown}`;
    if (checked.current === failure) return;
    if (!dueWarning(state, Date.now())) return;
    checked.current = failure;
    marking.current = true;
    void (async () => {
      await retryFailedBackup().catch(() => null);
      // Decided on the state after that try: a success leaves nothing to warn about, and an
      // offline failure never counts as shown — there is no banner for it.
      const due = dueWarning(await getBackupState(), Date.now());
      if (due && due !== 'offline' && (await hasUnsavedChanges())) {
        // Counted as seen before it shows, so a crash or quick exit never makes it show every launch.
        await markWarningShown();
        setShown(true);
      }
      await qc.invalidateQueries({ queryKey: backupStateKey });
    })().finally(() => {
      marking.current = false;
    });
  }, [state, shown, qc]);

  // The retry runs whether or not a banner shows: it is what clears a stale "no internet" once
  // the connection is back, and what gives up (backoff spent) on a failure that will not clear.
  // Every read of the state schedules it again: a return to the app starts the waits over, and a
  // retry that fails then leaves the same error behind. Not while signed out or while a conflict
  // waits for the user: a retry does nothing then, and would be due again at once, without end.
  const lastError = state?.linkedEmail && !state.conflict ? state.lastError : null;
  useEffect(() => {
    const delay = nextRetryDelayMs(lastError, Date.now(), isDeviceOnline());
    if (delay === null) return;
    const timer = setTimeout(() => {
      void retryFailedBackup()
        .catch(() => null)
        .then(() => qc.invalidateQueries({ queryKey: backupStateKey }))
        .finally(() => setTick((t) => t + 1));
    }, delay);
    return () => clearTimeout(timer);
  }, [lastError, dataUpdatedAt, tick, qc]);

  // The phone can't read its Google account: no backup runs, so it is said at every start.
  const signInAgain = Boolean(state?.linkLost) && !signInSeen;
  // A success clears `lastError`: the warning goes with it. Its text follows the latest failure.
  if (!state) return null;
  const warning = shown && state.lastError ? warningFor(state.lastError) : null;
  let message: string;
  if (signInAgain) message = t('backup:warning.signInAgain');
  else if (warning && warning !== 'offline') {
    message = backupWarningText(t, warning, state, i18n.language);
  } else return null;
  const askGoogle = signInAgain || warning === 'permission';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={message}
      onPress={() => {
        setShown(false);
        if (signInAgain) setSignInSeen(true);
        router.navigate((askGoogle ? '/(app)/backup' : '/settings') as Href);
      }}
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: colors.warningSurface, borderColor: colors.warning },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="alert" color={colors.warning} />
      <View style={styles.textSlot}>
        <IconWords style={[styles.text, { color: colors.textPrimary }]}>{message}</IconWords>
      </View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  pressed: { opacity: 0.7 },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  textSlot: { flex: 1, alignItems: 'flex-start' },
  text: { fontFamily: t.fontFamily, ...t.typography.body },
}));
