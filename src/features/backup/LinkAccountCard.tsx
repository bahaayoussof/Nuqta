import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  LayoutAnimation,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Icon } from '@/components/Icon';
import { NuqtaLoader } from '@/components/ui/NuqtaLoader';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTapLock } from '@/hooks/useTapLock';
import { DIMMED } from '@/theme/fade';
import { appMark, createStyles, radius, spacing, useColors } from '@/theme/tokens';

import { backupActionErrorKey, useBackupState, type useBackupActions } from './useBackup';
import { useLinkStripClose } from './useLinkStripClose';

/** How long "Backup is on" stays before the card goes. */
export const LINKED_MS = 1200;

/** The × as drawn about 11 dp wide; its button is 44, so it sits 16 from the edge and the words. */
const CLOSE_ICON = 16;
/**
 * Tajawal's letters sit this share of the font size above the middle of their line: its room above
 * the baseline and below it are uneven. Measured on Zaki's phone (Dec 30), where the words stood
 * higher than the × beside them.
 */
export const TAJAWAL_LIFT = 0.084;

/**
 * Home, while no Google account is linked (Zaki, Dec 30, 173-link-strip-measures.png): one slim
 * line above the recent transactions, a × at its start and "Link" at its end, that runs the Account
 * screen's linking. The × hides it (`useLinkStripClose`). A cancelled Google screen leaves it as it
 * was, a failure says why on it, and after a first backup it says so for a moment and goes. A
 * conflict is the app's own sheet; a missing Drive permission, its own warning.
 */
export function LinkAccountCard({ link }: { link: ReturnType<typeof useBackupActions>['link'] }) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const { data: state } = useBackupState();
  const { closed, close } = useLinkStripClose();
  const reduceMotion = useReduceMotion();
  const lock = useTapLock();
  const [opacity] = useState(() => new Animated.Value(1));
  const { isPending, isError, reset } = link;
  const linked = Boolean(state?.linkedEmail);
  const done = link.data?.kind === 'backed_up';

  useEffect(() => {
    if (!done) return;
    let gone = false;
    const timer = setTimeout(() => {
      void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
        if (gone) return;
        if (reduce) {
          reset();
          return;
        }
        Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => {
          // What is under the card slides up into its place.
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          reset();
        });
      });
    }, LINKED_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [done, opacity, reset]);

  // A failure that linked anyway (the first backup) is said by the Account screen and the warning:
  // it must not come back on this card after a later sign-out.
  useEffect(() => {
    if (linked && isError) reset();
  }, [linked, isError, reset]);

  // A link already on its way, or just done, is seen through even if the line was closed.
  const shown = Boolean(state) && (isPending || done || (!linked && !closed));
  // Faded out as it left: whole again for the next time it shows (after a sign-out). Not in the
  // fade's own callback, where the card is still on screen for a frame.
  useEffect(() => {
    if (!shown) opacity.setValue(1);
  }, [shown, opacity]);

  if (!shown) return null;

  const errorKey = isPending ? null : backupActionErrorKey(link.error);
  // Arabic words come down onto the line of the × (English is in the phone's own font).
  const drop = i18n.language === 'ar' ? TAJAWAL_LIFT * styles.title.fontSize * fontScale : 0;
  const onTheLine = { transform: [{ translateY: drop }] };
  const onClose = () => {
    // What is under the line slides up into its place.
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    reset();
    close();
  };

  return (
    <Animated.View style={{ opacity }}>
      <View testID="link-strip" style={[styles.strip, { backgroundColor: colors.surface }]}>
        {done ? (
          <View style={styles.done}>
            <View style={[styles.check, { backgroundColor: colors.received }]}>
              <Icon name="check" size={14} color="#FFFFFF" />
            </View>
            <Text style={[styles.title, onTheLine, { color: colors.textSecondary }]}>
              {t('home:linkAccount.done')}
            </Text>
          </View>
        ) : (
          <>
            {/* While linking the words and the × dim: the loader stays at full colour. */}
            <Pressable
              testID="link-strip-close"
              accessibilityRole="button"
              accessibilityLabel={t('home:linkAccount.close')}
              accessibilityState={{ disabled: isPending }}
              disabled={isPending}
              onPress={onClose}
              style={({ pressed }) => [
                styles.close,
                pressed && styles.pressed,
                isPending && styles.dimmed,
              ]}
            >
              <Icon name="close" size={CLOSE_ICON} color={colors.textSecondary} />
            </Pressable>
            <Pressable
              testID="link-account"
              accessibilityRole="button"
              accessibilityState={{ busy: isPending, disabled: isPending }}
              disabled={isPending}
              onPress={() => lock.run(() => link.mutate(undefined, { onSettled: lock.release }))}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <View style={[styles.words, onTheLine, isPending && styles.dimmed]}>
                <Text style={[styles.title, { color: colors.textSecondary }]}>
                  {t('home:linkAccount.title')}
                </Text>
                {errorKey ? (
                  <Text style={[styles.error, { color: colors.error }]}>{t(errorKey)}</Text>
                ) : null}
              </View>
              {isPending ? (
                <NuqtaLoader color={colors.textPrimary} dotColor={appMark.dotTo} />
              ) : (
                <Text style={[styles.action, onTheLine, { color: colors.textPrimary }]}>
                  {t('home:linkAccount.action')}
                </Text>
              )}
            </Pressable>
          </>
        )}
      </View>
    </Animated.View>
  );
}

const useStyles = createStyles((t) => ({
  // No border (Zaki, Dec 30): the surface alone sets it apart.
  strip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  close: { width: 44, alignItems: 'center', justifyContent: 'center' },
  // No room at its start: the close button's own is the 16 between the × and the words.
  link: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingEnd: spacing.space4,
  },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  words: { flex: 1, alignItems: 'flex-start', paddingVertical: spacing.space2 },
  pressed: { opacity: 0.7 },
  dimmed: { opacity: DIMMED },
  title: { fontFamily: t.fontFamily, ...t.typography.secondary },
  action: { fontFamily: t.fontFamily, ...t.typography.secondary, fontWeight: '700' },
  error: { fontFamily: t.fontFamily, ...t.typography.secondary },
  done: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
