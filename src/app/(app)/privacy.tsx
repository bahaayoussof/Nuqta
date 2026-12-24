import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { AppScrollView } from '@/components/AppScrollView';
import { createStyles, spacing, useColors } from '@/theme/tokens';
import { PRIVACY_POLICY } from '@/features/settings/privacyPolicy';
import {
  type PolicyBlock,
  policySpans,
  PRIVACY_POLICY_URL,
} from '@/features/settings/privacyPolicyTypes';

const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

/**
 * Privacy policy (Dec 12): the published policy, bundled so it reads offline, in the app's
 * language. Styled like About and pushed on the `(app)` stack. The public page stays the one
 * Google and Play link to; a link at the end opens it.
 */
export default function PrivacyPolicyScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const policy = PRIVACY_POLICY[i18n.language === 'en' ? 'en' : 'ar'];
  // Text sits at the language's start edge through the layout direction, never `textAlign` (bug-035):
  // in a right-to-left layout Android reads 'right' as the end edge, so Arabic went to the left.
  // The invisible mark sets each line's direction, so one that opens with a Latin name (the contact
  // lines) still reads and aligns like the rest.
  const mark = i18n.dir() === 'rtl' ? '\u200F' : '\u200E';

  const rich = (text: string) =>
    policySpans(text.replace(/^/gm, mark)).map((span, i) =>
      span.url ? (
        <Text
          key={i}
          accessibilityRole="link"
          onPress={() => open(span.url!)}
          style={[styles.link, { color: colors.primary }]}
        >
          {span.text}
        </Text>
      ) : (
        span.text
      ),
    );

  const block = (b: PolicyBlock, key: string) => {
    if (b.kind === 'p') {
      return (
        <Text key={key} style={[styles.paragraph, { color: colors.textSecondary }]}>
          {rich(b.text)}
        </Text>
      );
    }
    if (b.kind === 'list') {
      return (
        <View key={key} style={styles.list}>
          {b.items.map((item, i) => (
            <View key={i} style={styles.item}>
              <Text style={[styles.paragraph, { color: colors.textMuted }]}>•</Text>
              <Text style={[styles.paragraph, styles.itemText, { color: colors.textSecondary }]}>
                {rich(item)}
              </Text>
            </View>
          ))}
        </View>
      );
    }
    // The permissions table, one row per permission: its name, then why the app asks for it.
    return (
      <View key={key} style={styles.list}>
        {b.rows.map(([name, why], i) => (
          <View key={i} style={styles.row}>
            <Text style={[styles.rowName, { color: colors.textPrimary }]}>{name}</Text>
            <Text style={[styles.paragraph, { color: colors.textSecondary }]}>{rich(why)}</Text>
          </View>
        ))}
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={t('settings:privacy.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('settings:privacy.back')}
      />
      {/* `flex-start`: RTL start alignment follows the app language (bug-035). */}
      <AppScrollView contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {policy.title}
        </Text>
        <Text style={[styles.caption, { color: colors.textMuted }]}>{policy.effective}</Text>
        {policy.intro.map((b, i) => block(b, `intro-${i}`))}
        {policy.sections.map((section, s) => (
          <View key={s} style={styles.section}>
            <Text
              accessibilityRole="header"
              style={[styles.heading, { color: colors.textPrimary }]}
            >
              {section.heading}
            </Text>
            {section.blocks.map((b, i) => block(b, `${s}-${i}`))}
          </View>
        ))}
        <Text
          accessibilityRole="link"
          onPress={() => open(PRIVACY_POLICY_URL)}
          style={[styles.webLink, { color: colors.primary }]}
        >
          {t('settings:privacy.web')}
        </Text>
      </AppScrollView>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  body: { padding: spacing.space6, gap: spacing.space3, alignItems: 'flex-start' },
  title: { fontFamily: t.fontFamily, ...t.typography.title },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption },
  section: { gap: spacing.space2, alignSelf: 'stretch', marginTop: spacing.space3 },
  heading: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  paragraph: { fontFamily: t.fontFamily, ...t.typography.body },
  link: { textDecorationLine: 'underline' },
  list: { gap: spacing.space2, alignSelf: 'stretch' },
  item: { flexDirection: 'row', gap: spacing.space2 },
  itemText: { flexShrink: 1 },
  row: { gap: spacing.space1 },
  rowName: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  webLink: {
    fontFamily: t.fontFamily,
    ...t.typography.bodyStrong,
    textDecorationLine: 'underline',
    marginTop: spacing.space4,
  },
}));
