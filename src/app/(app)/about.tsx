import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { BottomSheet } from '@/components/BottomSheet';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { useResetTours } from '@/features/onboarding/SectionTour';
import { AboutHero } from '@/features/settings/AboutHero';
import { runningOtaNumber, runningUpdate } from '@/features/updates/runningUpdate';
import { useTimedFlag } from '@/hooks/useTimedFlag';
import { ICON_LICENSE_URL, LATEST_RELEASE_URL, SITE_URL } from '@/lib/links';
import { createStyles, spacing, useColors } from '@/theme/tokens';

const ABOUT_PARAGRAPHS = ['p1', 'p2'] as const;

/** With no browser on the phone, a link does nothing. */
const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

/**
 * About (010 FR-014/FR-015; the look is Zaki's, Dec 25 and 27): Nuqta's mark and name, who made it,
 * and buttons to share it, open the site or write to us; under them what the app does, then in
 * faded lines the icon credit from 009 behind "Icon credits", the app tour again and the privacy
 * policy, and last the version and the update's short number. A long press on those two copies them
 * with the update's full id, so a user can tell the developer exactly what is on their phone
 * (improvement 8). Pushed on the `(app)` stack, so no tab bar.
 */
export default function AboutScreen() {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const resetTours = useResetTours();
  const insets = useSafeAreaInsets();
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [copiedVisible, showCopied] = useTimedFlag();
  const version = Constants.expoConfig?.version ?? '';
  const ota = runningOtaNumber(version);
  const faded = [styles.faded, { color: colors.textMuted }];

  // The app's one tour is on Home: it shows again there.
  const replayTour = () => {
    resetTours();
    router.dismissTo('/(app)/(tabs)' as Href);
  };

  // With nothing on the phone to share with, the button does nothing.
  const share = () =>
    void Share.share({
      // The address on its own line: it keeps its order inside Arabic text.
      message: `${t('settings:about.shareMessage')}\n${LATEST_RELEASE_URL}`,
    }).catch(() => undefined);

  const copyUpdate = async () => {
    const update = runningUpdate();
    const text = [
      `Nuqta ${version}`,
      `OTA ${ota}`,
      update?.id,
      update?.at == null ? null : new Date(update.at).toISOString(),
    ]
      .filter(Boolean)
      .join(' · ');
    try {
      await Clipboard.setStringAsync(text);
      showCopied();
    } catch {
      // Nothing was copied, so nothing says it was.
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('settings:about.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('settings:about.back')}
      />
      <View style={styles.screen}>
        <AppScrollView
          // Only the phone's own bottom area: more made a page that fits scroll (Zaki, Dec 31).
          contentContainerStyle={{ paddingBottom: insets.bottom }}
          onScrollBeginDrag={hideToasts}
        >
          <AboutHero
            onShare={share}
            onOpenSite={() => open(SITE_URL)}
            onContact={() => router.push('/(app)/support' as Href)}
          />
          {/* `flex-start`: RTL start alignment follows the app language (bug-035). */}
          <View style={styles.body}>
            {ABOUT_PARAGRAPHS.map((key) => (
              <Text key={key} style={[styles.paragraph, { color: colors.textSecondary }]}>
                {t(`settings:about.${key}`)}
              </Text>
            ))}
            {/* Close under the text: plain words, then the two links on one line (Zaki, Dec 27). */}
            <View style={styles.links}>
              <Pressable
                onPress={() => setCreditsOpen(true)}
                accessibilityRole="button"
                hitSlop={LINK_SLOP}
                style={styles.link}
              >
                <Text style={faded}>{t('settings:about.creditsHeading')}</Text>
              </Pressable>
              <View style={styles.pair}>
                <Pressable
                  onPress={replayTour}
                  accessibilityRole="button"
                  hitSlop={LINK_SLOP}
                  style={styles.link}
                >
                  <Text style={faded}>{t('settings:about.tour')}</Text>
                </Pressable>
                <Text style={faded} importantForAccessibility="no">
                  •
                </Text>
                <Pressable
                  onPress={() => router.push('/(app)/privacy' as Href)}
                  accessibilityRole="button"
                  hitSlop={LINK_SLOP}
                  style={styles.link}
                >
                  <Text style={faded}>{t('settings:about.privacy')}</Text>
                </Pressable>
              </View>
            </View>
            <Pressable
              testID="about-numbers"
              onLongPress={() => void copyUpdate()}
              // TalkBack reads it as "double-tap and hold to …".
              accessibilityActions={[{ name: 'longpress', label: t('settings:about.otaCopy') }]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'longpress') void copyUpdate();
              }}
              style={styles.numbers}
            >
              <Text style={faded}>{t('settings:about.version', { version })}</Text>
              <Text style={faded}>{t('settings:about.ota', { number: ota })}</Text>
            </Pressable>
          </View>
        </AppScrollView>
        <ToastOverlay>
          <Toast visible={copiedVisible} message={t('settings:about.otaCopied')} />
        </ToastOverlay>
      </View>

      <BottomSheet
        visible={creditsOpen}
        title={t('settings:about.creditsHeading')}
        closeAccessibilityLabel={t('settings:about.creditsClose')}
        onClose={() => setCreditsOpen(false)}
      >
        <View style={styles.credits}>
          {/* The credit reads and wraps left to right in both languages (FR-014). */}
          <View style={styles.ltr}>
            <Text style={[styles.paragraph, { color: colors.textPrimary }]}>
              {t('settings:about.credit')}
            </Text>
          </View>
          <Pressable
            onPress={() => open(ICON_LICENSE_URL)}
            accessibilityRole="link"
            style={styles.touch}
          >
            <Text style={[styles.paragraph, styles.underlined, { color: colors.primary }]}>
              {t('settings:about.license')}
            </Text>
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}

/** The faded links sit close together; this much around each still presses it. */
const LINK_SLOP = 8;
/** The least height of something to press. */
const TOUCH = 44;

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  body: {
    paddingHorizontal: spacing.space6,
    paddingTop: spacing.space3,
    gap: spacing.space2,
    alignItems: 'flex-start',
  },
  paragraph: { fontFamily: t.fontFamily, ...t.typography.body },
  faded: { fontFamily: t.fontFamily, ...t.typography.secondary },
  links: { alignSelf: 'stretch', alignItems: 'flex-start' },
  link: { paddingVertical: spacing.space1 + 2 },
  // `flexWrap`: at a large font size the second link moves under the first.
  pair: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.space3 },
  // A gap above, so the two numbers stand on their own.
  numbers: {
    alignItems: 'flex-start',
    minHeight: TOUCH,
    marginTop: spacing.space2,
    gap: spacing.space2,
  },
  touch: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center' },
  underlined: { textDecorationLine: 'underline' },
  ltr: { direction: 'ltr', alignSelf: 'stretch' },
  credits: {
    alignItems: 'flex-start',
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space4,
    paddingBottom: spacing.space1,
  },
}));
