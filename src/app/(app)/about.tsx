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
import { Icon, type IconName } from '@/components/Icon';
import { useCentredLabel } from '@/components/opticalCentring';
import { hideToasts, Toast, ToastOverlay } from '@/components/Toast';
import { AboutHero } from '@/features/settings/AboutHero';
import { runningOtaNumber, runningUpdate } from '@/features/updates/runningUpdate';
import { useTimedFlag } from '@/hooks/useTimedFlag';
import { ICON_LICENSE_URL, LATEST_RELEASE_URL, SITE_URL } from '@/lib/links';
import { createStyles, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

const ABOUT_PARAGRAPHS = ['p1', 'p2'] as const;

/** With no browser on the phone, a link does nothing. */
const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

/**
 * About (010 FR-014/FR-015; the look is Zaki's, Dec 25): Nuqta's mark and name, who made it, and
 * buttons to share it, open the site or write to us; under them what the app does and the icon
 * credit from 009 behind "Icon credits", then right under it the version and the update's short
 * number, the last thing on the page. A long press on them copies both with the update's full id,
 * so a user can tell the developer exactly what is on their phone (improvement 8). Pushed on the
 * `(app)` stack, so no tab bar.
 */
export default function AboutScreen() {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [copiedVisible, showCopied] = useTimedFlag();
  const version = Constants.expoConfig?.version ?? '';
  const ota = runningOtaNumber(version);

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
          contentContainerStyle={{ paddingBottom: insets.bottom + spacing.space4 }}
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
            <Pressable
              onPress={() => setCreditsOpen(true)}
              accessibilityRole="button"
              style={[styles.touch, styles.creditsLine]}
            >
              <SmallLine icon="copyright" text={t('settings:about.creditsHeading')} />
            </Pressable>
            <Pressable
              testID="about-numbers"
              onLongPress={() => void copyUpdate()}
              // TalkBack reads it as "double-tap and hold to …".
              accessibilityActions={[{ name: 'longpress', label: t('settings:about.otaCopy') }]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'longpress') void copyUpdate();
              }}
              style={[styles.touch, styles.numbers]}
            >
              <SmallLine icon="tag" text={t('settings:about.version', { version })} />
              <SmallLine icon="cloudDownload" text={t('settings:about.ota', { number: ota })} />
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

/** A small muted line with its icon at the start, the two centred on each other (Zaki, Dec 25). */
function SmallLine({ icon, text }: { icon: IconName; text: string }) {
  const styles = useStyles();
  const { textMuted } = useColors();
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(typography.caption.fontSize);
  return (
    <View style={styles.line}>
      <Icon name={icon} size={SMALL_ICON} color={textMuted} />
      <Text style={[styles.small, centred, { color: textMuted }]}>{text}</Text>
    </View>
  );
}

const SMALL_ICON = 16;
/** The least height of something to press. */
const TOUCH = 44;

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  body: {
    paddingHorizontal: spacing.space6,
    paddingTop: spacing.space5,
    gap: spacing.space2,
    alignItems: 'flex-start',
  },
  paragraph: { fontFamily: t.fontFamily, ...t.typography.body },
  // The two numbers are 8 apart, and 16 under the credits, so they stand on their own (Zaki, Dec
  // 26). To keep 44 to press, the credits take the space above them, up to the paragraph, and the
  // numbers start right at their top.
  creditsLine: { justifyContent: 'flex-end', marginTop: -spacing.space2 },
  numbers: { justifyContent: 'flex-start', marginTop: spacing.space2, gap: spacing.space2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  // `flexShrink`: a long line wraps beside its icon at a large font size.
  small: { flexShrink: 1, fontFamily: t.fontFamily, ...t.typography.caption },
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
