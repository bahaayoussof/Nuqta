import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/design-system/Badge';
import { Icon } from '@/design-system/Icon';
import { createStyles, radius, spacing, useColors } from '@/design-system/tokens';

import { isolateLtr, type EditCapabilities, type RowAccess } from './signInMethods';

/** Pencil glyph size (tasks T017); `hitSlop` brings the target to 44 dp (FR-030). */
const PEN = 18;
const PEN_SLOP = (44 - PEN) / 2;

interface Field {
  key: string;
  label: string;
  value: string;
  access: RowAccess;
  /** `pen` for name/email, `chip` (تغيير) for password. */
  control?: 'pen' | 'chip';
  controlLabel?: string;
  onPress?: () => void;
  /** Extra line under the value (the pending email, FR-016). */
  note?: string;
}

/**
 * 012 Account card (spec FR-004–FR-006, FR-014, FR-016, FR-021, FR-030; contracts/account-ui.md):
 * four label-over-value rows with hairline dividers. Rows, pencils, the تغيير chip and lock reasons
 * come from `editCapabilities`. A pending email change shows under the confirmed email.
 */
export function ProfileCard({
  name,
  email,
  pendingEmail,
  capabilities,
  onEditName,
  onEditEmail,
  onChangePassword,
}: {
  name: string;
  email: string;
  pendingEmail: string | null;
  capabilities: EditCapabilities;
  onEditName: () => void;
  onEditEmail: () => void;
  onChangePassword: () => void;
}) {
  const { t } = useTranslation('auth');
  const styles = useStyles();
  const colors = useColors();

  const fields: Field[] = [
    {
      key: 'name',
      label: t('account.displayName'),
      value: name,
      access: capabilities.name,
      control: 'pen',
      controlLabel: t('account.edit.name'),
      onPress: onEditName,
    },
    {
      key: 'email',
      label: t('account.email'),
      value: isolateLtr(email),
      access: capabilities.email,
      control: 'pen',
      controlLabel: t('account.edit.email'),
      onPress: onEditEmail,
      note: pendingEmail
        ? t('account.emailEdit.pending', { email: isolateLtr(pendingEmail) })
        : undefined,
    },
    {
      key: 'password',
      label: t('account.passwordLabel'),
      value: '••••••••',
      access: capabilities.password,
      control: 'chip',
      controlLabel: t('account.edit.password'),
      onPress: onChangePassword,
    },
    {
      key: 'method',
      label: t('account.signInMethod.label'),
      value: t(capabilities.methodKey),
      access: { kind: 'none' },
    },
  ];

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      {fields.map((field, index) => (
        <Fragment key={field.key}>
          {index > 0 && <View style={[styles.divider, { backgroundColor: colors.divider }]} />}
          <ProfileField field={field} />
        </Fragment>
      ))}
    </View>
  );
}

function ProfileField({ field }: { field: Field }) {
  const { t } = useTranslation('auth');
  const styles = useStyles();
  const colors = useColors();
  const { access } = field;
  const reason = access.kind === 'locked' ? t(access.reasonKey) : null;

  let trailing: ReactNode = null;
  if (access.kind === 'edit' && field.control === 'pen') {
    trailing = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={field.controlLabel}
        hitSlop={PEN_SLOP}
        onPress={field.onPress}
        testID={`profile-${field.key}-edit`}
      >
        <Icon name="pen" size={PEN} color={colors.textMuted} />
      </Pressable>
    );
  } else if (access.kind === 'edit' && field.control === 'chip') {
    trailing = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={field.controlLabel}
        hitSlop={spacing.space3}
        onPress={field.onPress}
        testID={`profile-${field.key}-edit`}
      >
        <Badge label={t('account.change')} tone="info" />
      </Pressable>
    );
  }

  return (
    <View
      style={styles.row}
      testID={`profile-${field.key}-row`}
      // A locked row reads as one element: label, value, reason (contracts §Accessibility).
      accessible={reason !== null}
      accessibilityLabel={reason !== null ? `${field.label}, ${field.value}, ${reason}` : undefined}
    >
      {/* Stretched texts with textAlign 'left' (= start under the root RTL direction): a
          shrink-to-fit Tajawal Text is under-measured on Android and drops its last word (bug-007). */}
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>{field.label}</Text>
        <Text style={[styles.value, { color: colors.textPrimary }]}>{field.value}</Text>
        {field.note !== undefined && (
          <Text
            style={[styles.reason, { color: colors.textMuted }]}
            testID={`profile-${field.key}-note`}
          >
            {field.note}
          </Text>
        )}
        {reason !== null && (
          <Text style={[styles.reason, { color: colors.textMuted }]}>{reason}</Text>
        )}
      </View>
      {trailing}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  card: {
    marginHorizontal: spacing.margin,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.space4,
  },
  divider: { height: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingVertical: spacing.space3,
  },
  text: { flex: 1, gap: 2 },
  label: {
    textAlign: 'left',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.secondary.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
  },
  value: {
    textAlign: 'left',
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  reason: {
    textAlign: 'left',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.secondary.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));
