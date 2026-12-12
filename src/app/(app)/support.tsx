import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Dialog } from '@/design-system/Dialog';
import { FormGroup } from '@/design-system/FormGroup';
import { FormScreen } from '@/design-system/FormScreen';
import { Icon } from '@/design-system/Icon';
import { SegmentedControl } from '@/design-system/SegmentedControl';
import { TextInput } from '@/design-system/TextInput';
import { Toast, ToastOverlay } from '@/design-system/Toast';
import { createStyles, icon, radius, spacing, useColors } from '@/design-system/tokens';
import { useLinkedAccount } from '@/features/backup/useBackup';
import { useProfile } from '@/features/profile/useProfile';
import {
  buildSupportDraft,
  SUPPORT_KINDS,
  supportKindLabel,
  type SupportKind,
} from '@/features/support/supportEmail';
import { useTimedFlag } from '@/lib/useTimedFlag';
import {
  sendSupportMessage,
  SUPPORT_EMAIL,
  type SupportSendResult,
} from '@/services/support/supportSender';

const THUMB = 64;

/**
 * Help and support (Dec 12): the type (complaint or question), the name (the notebook's name or
 * the Google account's, editable), the message and an optional picture. Sending hands a prefilled
 * mail to the phone's mail app (`supportSender`); the user presses Send there. Pushed on the
 * `(app)` stack, so no tab bar.
 */
export default function SupportScreen() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const router = useRouter();
  const { profile } = useProfile();
  const { data: account } = useLinkedAccount();

  const [kind, setKind] = useState<SupportKind>('question');
  // Null until the user types: the shown name follows the saved name once it loads.
  const [typedName, setTypedName] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [messageError, setMessageError] = useState(false);
  const [sending, setSending] = useState(false);
  const [noMailApp, setNoMailApp] = useState(false);
  const [result, setResult] = useState<Exclude<SupportSendResult, 'cancelled' | 'unavailable'>>();
  const [resultVisible, showResult] = useTimedFlag();
  const [copiedVisible, showCopied] = useTimedFlag();
  const [imageFailedVisible, showImageFailed] = useTimedFlag();

  const savedName = profile.displayName?.trim() || account?.name?.trim() || '';
  const name = typedName ?? savedName;

  const pickImage = async () => {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (!picked.canceled && picked.assets[0]) setImageUri(picked.assets[0].uri);
    } catch {
      showImageFailed();
    }
  };

  const send = async () => {
    if (!message.trim()) {
      setMessageError(true);
      return;
    }
    setSending(true);
    const draft = buildSupportDraft(
      t,
      { kind, name, message, imageUri },
      {
        appVersion: Constants.expoConfig?.version ?? '',
        os: Platform.OS === 'ios' ? 'iOS' : 'Android',
        osVersion: String(Platform.Version),
      },
    );
    const outcome = await sendSupportMessage(draft);
    setSending(false);
    if (outcome === 'unavailable') {
      setNoMailApp(true);
    } else if (outcome !== 'cancelled') {
      setResult(outcome);
      showResult();
      if (outcome === 'sent') {
        setMessage('');
        setImageUri(null);
      }
    }
  };

  const copyEmail = async () => {
    await Clipboard.setStringAsync(SUPPORT_EMAIL).catch(() => undefined);
    setNoMailApp(false);
    showCopied();
  };

  const resultMessage =
    result === 'sent'
      ? t('settings:support.sent')
      : result === 'openedWithoutImage'
        ? t('settings:support.openedWithoutImage')
        : t('settings:support.opened');

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="form"
        title={t('settings:support.title')}
        onClose={() => router.back()}
        closeAccessibilityLabel={t('settings:support.close')}
      />
      <FormScreen
        identityIcon="support"
        identityCaption={t('settings:support.identityCaption')}
        note={t('settings:support.note')}
        saveLabel={t('settings:support.send')}
        onSave={() => void send()}
        pending={sending}
        errorText={null}
      >
        <FormGroup>
          <View style={styles.groupedRow}>
            <Text style={[styles.groupedLabel, { color: colors.textMuted }]}>
              {t('settings:support.kind')}
            </Text>
            <SegmentedControl<SupportKind>
              options={SUPPORT_KINDS.map((value) => ({
                value,
                label: supportKindLabel(t, value),
              }))}
              selected={kind}
              onSelect={setKind}
              accessibilityLabel={t('settings:support.kind')}
            />
          </View>
          <TextInput
            presentation="grouped"
            leadingIcon="user"
            label={t('settings:support.name')}
            placeholder={t('settings:support.namePlaceholder')}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            value={name}
            onChangeText={setTypedName}
          />
          <TextInput
            presentation="grouped"
            leadingIcon="note"
            multiline
            label={t('settings:support.message')}
            placeholder={t('settings:support.messagePlaceholder')}
            value={message}
            onChangeText={(text) => {
              setMessage(text);
              if (text.trim()) setMessageError(false);
            }}
            errorText={messageError ? t('settings:support.messageRequired') : undefined}
          />
          <View style={styles.groupedRow}>
            <Text style={[styles.groupedLabel, { color: colors.textMuted }]}>
              {t('settings:support.image')}
            </Text>
            {imageUri ? (
              <View style={styles.imageLine}>
                <Image source={{ uri: imageUri }} style={styles.thumb} />
                <Pressable
                  onPress={() => setImageUri(null)}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings:support.removeImage')}
                  hitSlop={spacing.space2}
                  style={styles.action}
                >
                  <Icon name="close" size={icon.size - spacing.space1} color={colors.textMuted} />
                  <Text style={[styles.actionText, { color: colors.textSecondary }]}>
                    {t('settings:support.removeImage')}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => void pickImage()}
                accessibilityRole="button"
                accessibilityLabel={t('settings:support.addImage')}
                hitSlop={spacing.space2}
                style={styles.action}
              >
                <Icon name="gallery" size={icon.size - spacing.space1} color={colors.textMuted} />
                <Text style={[styles.actionText, { color: colors.primary }]}>
                  {t('settings:support.addImage')}
                </Text>
              </Pressable>
            )}
          </View>
        </FormGroup>
      </FormScreen>

      <Dialog
        visible={noMailApp}
        title={t('settings:support.noMailTitle')}
        description={t('settings:support.noMailBody', { email: SUPPORT_EMAIL })}
        cancelLabel={t('settings:support.ok')}
        onCancel={() => setNoMailApp(false)}
        extraActions={[
          {
            label: t('settings:support.copyEmail'),
            onPress: () => void copyEmail(),
            variant: 'primary',
          },
        ]}
      />

      <ToastOverlay position="top">
        <Toast
          visible={resultVisible}
          message={resultMessage}
          variant={result === 'sent' ? 'success' : 'info'}
        />
        <Toast visible={copiedVisible} message={t('settings:support.copied')} />
        <Toast
          visible={imageFailedVisible}
          message={t('settings:support.imageFailed')}
          variant="error"
        />
      </ToastOverlay>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  // Same frame as a grouped TextInput row (DESIGN.md §10).
  groupedRow: {
    gap: spacing.space2,
    padding: spacing.space4,
  },
  groupedLabel: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  imageLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.md,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.space2,
    minHeight: 44,
  },
  actionText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
