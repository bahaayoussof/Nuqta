import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, BackHandler, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { Icon } from '@/design-system/Icon';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';

import { authenticate, isAuthenticating, phoneHasScreenLock, RELOCK_AFTER_MS } from './appLock';
import { useAppLock } from './useAppLock';

/**
 * `covered`: the app is in the background (or just back from a short trip), drawn as a plain
 * screen so the first frame back shows no amounts (and usually the recent-apps picture too).
 * `locked`: the lock screen; only the phone's lock opens it.
 */
export type LockState = 'unlocked' | 'covered' | 'locked';

type LockContextValue = {
  state: LockState;
  unlock: () => void;
  lockout: boolean;
};

const LockContext = createContext<LockContextValue>({
  state: 'unlocked',
  unlock: () => {},
  lockout: false,
});

/** True while anything of the app is hidden. Sheets use it to ignore Back under the lock. */
export function useAppLocked(): boolean {
  return useContext(LockContext).state !== 'unlocked';
}

/**
 * Wraps every screen (root layout). With the lock on, a cold start opens on the lock screen and
 * asks at once; the screens mount under it meanwhile, so the store still opens in parallel and
 * opening speed is unchanged. Leaving the app for `RELOCK_AFTER_MS` or more locks it again.
 * A sheet or tour (each its own native window) shows `LockCover` inside itself too.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const enabled = useAppLock().data === true;
  const [raw, setState] = useState<LockState>(enabled ? 'locked' : 'unlocked');
  // Turned off in Settings: nothing stays hidden.
  const state: LockState = enabled ? raw : 'unlocked';
  const [lockout, setLockout] = useState(false);
  const stateRef = useRef(state);
  const enabledRef = useRef(enabled);
  const backgroundAt = useRef<number | null>(null);
  const prompt = t('settings:appLock.prompt');
  const promptRef = useRef(prompt);
  useEffect(() => {
    stateRef.current = state;
    enabledRef.current = enabled;
    promptRef.current = prompt;
  }, [state, enabled, prompt]);

  const unlock = useCallback(() => {
    if (isAuthenticating()) return;
    void (async () => {
      // The phone's screen lock was removed: there is nothing to check, so the notebook opens
      // rather than stay shut for good.
      if (!(await phoneHasScreenLock())) {
        setState('unlocked');
        return;
      }
      const outcome = await authenticate(promptRef.current);
      if (outcome === 'ok' || outcome === 'no_screen_lock') {
        setLockout(false);
        setState('unlocked');
      } else {
        setLockout(outcome === 'lockout');
      }
    })();
  }, []);

  // Cold start with the lock on: ask straight away.
  useEffect(() => {
    if (stateRef.current === 'locked') unlock();
  }, [unlock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (!enabledRef.current) return;
      if (next === 'background') {
        // The PIN screen of the prompt itself pauses the app: not a trip away.
        if (isAuthenticating()) return;
        if (backgroundAt.current === null) backgroundAt.current = Date.now();
        if (stateRef.current === 'unlocked') setState('covered');
      } else if (next === 'active') {
        const at = backgroundAt.current;
        backgroundAt.current = null;
        // No trip recorded: the app only came back from its own prompt (cancelled there, the
        // lock screen's button asks again). Asking here would loop.
        if (at === null) return;
        if (stateRef.current === 'locked' || Date.now() - at >= RELOCK_AFTER_MS) {
          setState('locked');
          unlock();
        } else if (stateRef.current === 'covered') {
          setState('unlocked');
        }
      }
    });
    return () => sub.remove();
  }, [unlock]);

  // Back on the lock screen leaves the app; it never reaches the screen underneath.
  useEffect(() => {
    if (state === 'unlocked') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => sub.remove();
  }, [state]);

  const value = useMemo(() => ({ state, unlock, lockout }), [state, unlock, lockout]);
  const hidden = state !== 'unlocked';

  return (
    <LockContext.Provider value={value}>
      <View
        style={styles.fill}
        collapsable={false}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={hidden}
      >
        {children}
      </View>
      <LockCover />
    </LockContext.Provider>
  );
}

/** The lock screen, or the plain cover, filling whatever window it is in; nothing when open. */
export function LockCover() {
  const { state, unlock, lockout } = useContext(LockContext);
  const { t, i18n } = useTranslation();
  const colors = useColors();
  const themed = useStyles();
  if (state === 'unlocked') return null;
  return (
    <View
      style={[styles.cover, { backgroundColor: colors.background, direction: i18n.dir() }]}
      accessibilityViewIsModal
    >
      {state === 'locked' ? (
        <View style={themed.column}>
          <View
            style={[themed.well, { backgroundColor: colors.surfaceSubtle }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Icon name="lock" size={36} color={colors.textPrimary} />
          </View>
          <Text accessibilityRole="header" style={[themed.title, { color: colors.textPrimary }]}>
            {t('settings:appLock.lockedTitle')}
          </Text>
          <Text style={[themed.body, { color: colors.textMuted }]}>
            {t('settings:appLock.lockedBody')}
          </Text>
          {lockout ? (
            <Text accessibilityLiveRegion="polite" style={[themed.body, { color: colors.error }]}>
              {t('settings:appLock.lockout')}
            </Text>
          ) : null}
          <View style={themed.action}>
            <Button label={t('settings:appLock.unlock')} onPress={unlock} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Above everything drawn in the same window (the FAB and tab bar carry elevation).
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 1000,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const useStyles = createStyles((t) => ({
  column: {
    width: '100%',
    maxWidth: 320,
    paddingHorizontal: spacing.space6,
    alignItems: 'center',
    gap: spacing.space3,
  },
  well: {
    width: 80,
    height: 80,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.space2,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.title.fontSize,
    lineHeight: t.typography.title.lineHeight,
    fontWeight: t.typography.title.fontWeight,
    textAlign: 'center',
  },
  body: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
  action: { alignSelf: 'stretch', marginTop: spacing.space4 },
}));
