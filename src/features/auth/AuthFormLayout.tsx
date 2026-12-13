import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderIconAction } from '@/design-system/AppHeader';
import { Wordmark } from '@/design-system/Wordmark';
import { createStyles, spacing, useColors } from '@/design-system/tokens';

const AUTH_WORDMARK_WIDTH = 112;

export interface AuthFormLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  primaryButton: ReactNode;
  bottomRow: ReactNode;
  onBack?: () => void;
  backAccessibilityLabel?: string;
}

/**
 * Shared skeleton for auth form screens (sign-in, sign-up, forgot-password): centred 112px
 * wordmark + title + subtitle + fields vertically centred above a KeyboardAvoidingView-pinned
 * bottom block (primary button + single text-link row).
 */
export function AuthFormLayout({
  title,
  subtitle,
  children,
  primaryButton,
  bottomRow,
  onBack,
  backAccessibilityLabel,
}: AuthFormLayoutProps) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { i18n } = useTranslation();
  const backIcon = i18n.dir() === 'rtl' ? 'chevronRight' : 'chevronLeft';

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior="padding"
    >
      {onBack ? (
        <View style={[styles.backButton, { top: insets.top + spacing.space3 }]}>
          <HeaderIconAction
            icon={backIcon}
            onPress={onBack}
            accessibilityLabel={backAccessibilityLabel ?? ''}
          />
        </View>
      ) : null}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + spacing.space4 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Wordmark width={AUTH_WORDMARK_WIDTH} color={colors.wordmark} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
        <View style={styles.fields}>{children}</View>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.space6 }]}>
        {primaryButton}
        {bottomRow}
      </View>
    </KeyboardAvoidingView>
  );
}

/**
 * Shared prompt + inline tappable link row under the primary button (e.g. "Don't have an account?
 * Create one", "Remembered it? Sign in").
 */
export function AuthLinkRow({
  prefix,
  linkLabel,
  onPress,
}: {
  prefix: string;
  linkLabel: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();

  return (
    <Text style={[styles.linkRow, { color: colors.textSecondary }]}>
      {prefix}
      <Text
        accessibilityRole="link"
        style={[styles.linkAction, { color: colors.textPrimary }]}
        onPress={onPress}
      >
        {linkLabel}
      </Text>
    </Text>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  backButton: {
    position: 'absolute',
    start: spacing.space4,
    zIndex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.space6,
    paddingBottom: spacing.space4,
    gap: spacing.space6,
  },
  header: {
    alignItems: 'center',
    gap: spacing.space2,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.title.fontSize,
    fontWeight: t.typography.title.fontWeight,
    lineHeight: t.typography.title.lineHeight,
    textAlign: 'center',
    marginTop: spacing.space2,
  },
  subtitle: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    fontWeight: t.typography.body.fontWeight,
    lineHeight: t.typography.body.lineHeight,
    textAlign: 'center',
  },
  fields: {
    gap: spacing.space4,
  },
  bottom: {
    paddingHorizontal: spacing.space6,
    paddingTop: spacing.space3,
    gap: spacing.space3,
  },
  linkRow: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
  linkAction: {
    fontWeight: t.typography.bodyStrong.fontWeight,
    textDecorationLine: 'underline',
  },
}));
