import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, LayoutAnimation, Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { NuqtaLoader } from '@/components/ui/NuqtaLoader';
import { useTapLock } from '@/hooks/useTapLock';
import { DIMMED } from '@/theme/fade';
import { appMark, createStyles, icon, radius, spacing, useColors } from '@/theme/tokens';

import { backupActionErrorKey, useBackupState, type useBackupActions } from './useBackup';

/** How long "Backup is on" stays before the card goes. */
export const LINKED_MS = 1200;

/**
 * Home, while no Google account is linked (Zaki, Dec 29, 127-link-no-button.gif): a card above the
 * recent transactions, tappable as a whole, that runs the Account screen's linking. A cancelled
 * Google screen leaves it as it was, a failure says why on it, and after a first backup it says so
 * for a moment and goes. A conflict is the app's own sheet; a missing Drive permission, its own
 * warning.
 */
export function LinkAccountCard({ link }: { link: ReturnType<typeof useBackupActions>['link'] }) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { data: state } = useBackupState();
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

  const shown = Boolean(state) && (!linked || isPending || done);
  // Faded out as it left: whole again for the next time it shows (after a sign-out). Not in the
  // fade's own callback, where the card is still on screen for a frame.
  useEffect(() => {
    if (!shown) opacity.setValue(1);
  }, [shown, opacity]);

  if (!shown) return null;

  const errorKey = isPending ? null : backupActionErrorKey(link.error);
  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';

  return (
    <Animated.View style={{ opacity }}>
      <Pressable
        testID="link-account"
        accessibilityRole="button"
        accessibilityState={{ busy: isPending, disabled: isPending || done }}
        disabled={isPending || done}
        onPress={() => lock.run(() => link.mutate(undefined, { onSettled: lock.release }))}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: pressed ? colors.surfaceSubtle : colors.surface,
            borderColor: colors.borderDefault,
          },
        ]}
      >
        {done ? (
          <>
            <View style={[styles.check, { backgroundColor: colors.received }]}>
              <Icon name="checkWhole" size={14} color="#FFFFFF" />
            </View>
            <View style={styles.words}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('home:linkAccount.done')}
              </Text>
            </View>
          </>
        ) : (
          <>
            {/* While linking only the card dims: the loader stays at full colour. */}
            <View style={[styles.words, isPending && styles.dimmed]}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('home:linkAccount.title')}
              </Text>
              <Text
                style={[styles.body, { color: errorKey ? colors.error : colors.textSecondary }]}
              >
                {errorKey ? t(errorKey) : t('home:linkAccount.body')}
              </Text>
            </View>
            {isPending ? (
              <NuqtaLoader color={colors.textPrimary} dotColor={appMark.dotTo} />
            ) : (
              <Icon name={chevron} size={icon.size - spacing.space1} color={colors.textSecondary} />
            )}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const useStyles = createStyles((t) => ({
  card: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  // `flex-start`: RTL start alignment follows the app language (bug-035).
  words: { flex: 1, alignItems: 'flex-start' },
  dimmed: { opacity: DIMMED },
  title: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  body: { fontFamily: t.fontFamily, ...t.typography.secondary },
  check: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
