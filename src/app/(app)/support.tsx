import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { BottomSheet } from '@/components/BottomSheet';
import { DiscardSheet } from '@/components/DiscardSheet';
import { FormGroup } from '@/components/FormGroup';
import { FormScreen } from '@/components/FormScreen';
import { Icon } from '@/components/Icon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextInput } from '@/components/TextInput';
import { Toast, ToastOverlay } from '@/components/Toast';
import { phoneSystem } from '@/lib/phoneSystem';
import { withSystemScreen } from '@/lib/systemScreen';
import {
  componentSize,
  createStyles,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useColors,
} from '@/theme/tokens';
import { useLinkedAccount } from '@/features/backup/useBackup';
import { useProfile } from '@/features/profile/useProfile';
import { deletePickedCopies } from '@/features/support/pickedImages';
import {
  buildSupportDraft,
  SUPPORT_KINDS,
  supportCopyText,
  supportKindLabel,
  type SupportKind,
} from '@/features/support/supportEmail';
import { runningOtaNumber, runningUpdate } from '@/features/updates/runningUpdate';
import { useLeaveGuard, useReportDirty } from '@/hooks/useLeaveGuard';
import { useTimedFlag } from '@/hooks/useTimedFlag';
import {
  sendSupportMessage,
  SUPPORT_EMAIL,
  type SupportDraft,
  type SupportSendResult,
} from '@/services/support/supportSender';

const MAX_IMAGES = 5;

/**
 * Help and support (Dec 12): the type (complaint or question), the name (the notebook's name or
 * the Google account's, editable), the message and an optional picture. Sending hands a prefilled
 * mail to the phone's mail app (`supportSender`); the user presses Send there. Pushed on the
 * `(app)` stack, so no tab bar.
 *
 * Spec 022: on Android the form can't know whether the mail left, so the message and the photos
 * stay after the mail app (DC-001). Closing with something typed or picked asks first, as the other
 * forms do (DC-005). The app's copies of picked photos are deleted when a photo is removed and when
 * the form closes, not on the way back from the mail app, which may still be reading them (DC-006).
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
  const [imageUris, setImageUris] = useState<string[]>([]);
  const [messageError, setMessageError] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [sending, setSending] = useState(false);
  // The mail that no app could open, kept so the sheet can copy all of it (DC-004).
  const [unsentDraft, setUnsentDraft] = useState<SupportDraft | null>(null);
  const [result, setResult] = useState<Exclude<SupportSendResult, 'cancelled' | 'unavailable'>>();
  const [resultVisible, showResult] = useTimedFlag();
  const [copiedVisible, showCopied] = useTimedFlag();
  const [imageFailedVisible, showImageFailed] = useTimedFlag();

  const savedName = profile.displayName?.trim() || account?.name?.trim() || '';
  const name = typedName ?? savedName;

  const guard = useLeaveGuard(() => router.back());
  const dirty = message.trim() !== '' || imageUris.length > 0;
  useReportDirty(dirty, guard.onDirtyChange);

  // Whatever is still picked when the form goes, by ✕, back or "Close without saving".
  const imageUrisRef = useRef(imageUris);
  useEffect(() => {
    imageUrisRef.current = imageUris;
  }, [imageUris]);
  useEffect(() => () => deletePickedCopies(imageUrisRef.current), []);

  const version = Constants.expoConfig?.version ?? '';
  const context = useMemo(() => {
    const running = runningUpdate();
    const system = phoneSystem();
    return {
      appVersion: version,
      update: running ? `${runningOtaNumber(version)} (${running.id.slice(0, 8)})` : null,
      os: system.os,
      osVersion: system.version,
    };
  }, [version]);

  const pickImage = async () => {
    const remaining = MAX_IMAGES - imageUris.length;
    if (remaining <= 0) return;
    try {
      const picked = await withSystemScreen(() =>
        ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.7,
          allowsMultipleSelection: true,
          selectionLimit: remaining,
        }),
      );
      if (!picked.canceled && picked.assets.length > 0) {
        setImageUris((prev) => [...prev, ...picked.assets.map((a) => a.uri)].slice(0, MAX_IMAGES));
      }
    } catch {
      showImageFailed();
    }
  };

  const removeImage = (index: number) => {
    const removed = imageUris[index];
    const rest = imageUris.filter((_, i) => i !== index);
    setImageUris(rest);
    // The same photo can be picked twice: its copy goes only when no tile shows it.
    if (removed && !rest.includes(removed)) deletePickedCopies([removed]);
  };

  const send = async () => {
    setAttempts((n) => n + 1);
    if (!message.trim()) {
      setMessageError(true);
      return;
    }
    setSending(true);
    const draft = buildSupportDraft(t, { kind, name, message, imageUris }, context);
    const outcome = await sendSupportMessage(draft);
    setSending(false);
    if (outcome === 'unavailable') {
      setUnsentDraft(draft);
    } else if (outcome !== 'cancelled') {
      setResult(outcome);
      showResult();
      // Only iOS can say the mail left. Android keeps everything (DC-001).
      if (outcome === 'sent') {
        deletePickedCopies(imageUris);
        setMessage('');
        setImageUris([]);
      }
    }
  };

  const copyMessage = async () => {
    const draft = unsentDraft;
    setUnsentDraft(null);
    if (!draft) return;
    try {
      await Clipboard.setStringAsync(supportCopyText(t, draft));
      showCopied();
    } catch {
      // Nothing was copied, so nothing says it was.
    }
  };

  const resultMessage =
    result === 'sent'
      ? t('settings:support.sent')
      : result === 'openedWithoutImage'
        ? t('settings:support.openedWithoutImage')
        : t('settings:support.opened');

  const imageLabel =
    imageUris.length === 0
      ? t('settings:support.image')
      : t('settings:support.imageCount', { count: imageUris.length });

  const messagePlaceholder =
    kind === 'complaint'
      ? t('settings:support.messagePlaceholders.complaint')
      : t('settings:support.messagePlaceholders.question');

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="form"
        title={t('settings:support.title')}
        onClose={guard.close}
        closeAccessibilityLabel={t('settings:support.close')}
      />
      {/* Below the header, so the toast shows at the top like every other screen. */}
      <View style={styles.content}>
        <FormScreen
          identityIcon="support"
          identityCaption={t('settings:support.identityCaption')}
          note={t('settings:support.note')}
          saveLabel={t('settings:support.send')}
          onSave={() => void send()}
          pending={sending}
          errorText={null}
          attempts={attempts}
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
              placeholder={messagePlaceholder}
              value={message}
              onChangeText={(text) => {
                setMessage(text);
                if (text.trim()) setMessageError(false);
              }}
              errorText={messageError ? t('settings:support.messageRequired') : undefined}
            />
            <View style={styles.groupedRow}>
              <Text style={[styles.groupedLabel, { color: colors.textMuted }]}>{imageLabel}</Text>
              <View style={styles.photoRow}>
                {imageUris.map((uri, index) => (
                  <View key={`${uri}-${index}`} style={styles.photoTile}>
                    <Image source={{ uri }} style={styles.photoImage} />
                    <Pressable
                      onPress={() => removeImage(index)}
                      accessibilityRole="button"
                      accessibilityLabel={t('settings:support.removeImage')}
                      hitSlop={spacing.space2}
                      style={[
                        styles.removeBadge,
                        {
                          backgroundColor: colors.attachmentRemoveBg,
                          borderColor: colors.attachmentRemoveBorder,
                        },
                      ]}
                    >
                      <Icon
                        name="close"
                        size={componentSize.attachmentRemoveIcon}
                        color={colors.attachmentRemoveIcon}
                      />
                    </Pressable>
                  </View>
                ))}
                {imageUris.length < MAX_IMAGES ? (
                  <Pressable
                    onPress={() => void pickImage()}
                    accessibilityRole="button"
                    accessibilityLabel={t('settings:support.addImage')}
                    style={[styles.addTile, { borderColor: colors.attachmentAddBorder }]}
                  >
                    <Icon name="plus" size={icon.size} color={colors.attachmentAddIcon} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          </FormGroup>
        </FormScreen>

        <BottomSheet
          visible={unsentDraft !== null}
          title={t('settings:support.noMailTitle')}
          message={t('settings:support.noMailBody', { email: SUPPORT_EMAIL })}
          closeAccessibilityLabel={t('settings:support.ok')}
          cancelLabel={t('settings:support.ok')}
          onClose={() => setUnsentDraft(null)}
          primaryAction={{
            label: t('settings:support.copyMessage'),
            onPress: () => void copyMessage(),
          }}
        />
        <DiscardSheet {...guard.sheet} />

        <ToastOverlay>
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
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  content: { flex: 1 },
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
  photoRow: {
    direction: 'ltr',
    flexDirection: t.isArabic ? 'row-reverse' : 'row',
    flexWrap: 'wrap',
    alignSelf: 'flex-start',
    gap: spacing.space3,
    paddingTop: spacing.space1,
  },
  photoTile: {
    width: componentSize.attachmentTile,
    height: componentSize.attachmentTile,
  },
  photoImage: {
    width: componentSize.attachmentTile,
    height: componentSize.attachmentTile,
    borderRadius: radius.xl,
  },
  removeBadge: {
    position: 'absolute',
    top: componentSize.attachmentRemoveOffset,
    ...(t.isArabic
      ? { left: componentSize.attachmentRemoveOffset }
      : { right: componentSize.attachmentRemoveOffset }),
    width: componentSize.attachmentRemoveBadge,
    height: componentSize.attachmentRemoveBadge,
    borderRadius: radius.full,
    borderWidth: hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    width: componentSize.attachmentTile,
    height: componentSize.attachmentTile,
    borderRadius: radius.xl,
    borderWidth: componentSize.attachmentDashedWidth,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
