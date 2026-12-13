import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput as RNTextInput,
  View,
  type TextInputProps as RNTextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Icon } from '@/design-system/Icon';
import { createStyles } from '@/design-system/tokens';

const SHEET_BG = '#12151C';
const SCRIM_BG = 'rgba(4,7,12,0.62)';
const TEXT_PRIMARY = '#F4F7FB';
const LABEL_COLOR = '#748094';
const ERROR_COLOR = '#F26D6D';
const ERROR_TEXT = '#FFA0A0';
const SAVE_TEXT = '#0B0F17';

export interface AccountEditSheetProps {
  visible: boolean;
  title: string;
  closeAccessibilityLabel: string;
  onClose: () => void;
  errorText?: string | null;
  saveLabel: string;
  onSave: () => void;
  saving?: boolean;
  children: ReactNode;
  footerNote?: string;
}

/**
 * Shared bottom sheet for the account edit flows (name, email, password).
 * Renders a dark elevated sheet above the keyboard with a single top error banner,
 * content-sized body, and a pinned gradient save button.
 */
export function AccountEditSheet({
  visible,
  title,
  closeAccessibilityLabel,
  onClose,
  errorText,
  saveLabel,
  onSave,
  saving = false,
  children,
  footerNote,
}: AccountEditSheetProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { i18n } = useTranslation();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.root, { direction: i18n.dir() }]}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={onClose}
          accessible={false}
          testID="account-sheet-scrim"
        />
        <View style={[styles.sheet, { paddingBottom: 10 + insets.bottom }]}>
          <View
            style={styles.handle}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={closeAccessibilityLabel}
              hitSlop={8}
              style={styles.closeButton}
              testID="account-sheet-close"
            >
              <Icon name="close" size={16} color={TEXT_PRIMARY} />
            </Pressable>
          </View>

          {errorText ? (
            <View style={styles.errorBanner} accessibilityRole="alert" testID="account-sheet-error">
              <Icon name="alert" size={16} color={ERROR_COLOR} />
              <Text style={styles.errorBannerText}>{errorText}</Text>
            </View>
          ) : null}

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            {children}
          </ScrollView>

          {footerNote ? <Text style={styles.footerNote}>{footerNote}</Text> : null}

          <Pressable
            onPress={onSave}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={saveLabel}
            accessibilityState={{ disabled: saving, busy: saving }}
            style={({ pressed }) => [styles.saveButton, pressed && !saving && styles.savePressed]}
            testID="account-sheet-save"
          >
            <Svg
              width="100%"
              height="100%"
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              <Defs>
                <LinearGradient id="saveBtnGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#FFFFFF" />
                  <Stop offset="1" stopColor="#E8EEF6" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" rx={14} ry={14} fill="url(#saveBtnGrad)" />
            </Svg>
            {saving ? (
              <ActivityIndicator color={SAVE_TEXT} />
            ) : (
              <View style={styles.saveContent}>
                <Text style={styles.saveLabel}>{saveLabel}</Text>
                <Icon name="check" size={18} color={SAVE_TEXT} />
              </View>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface SheetFieldProps
  extends Pick<
    RNTextInputProps,
    | 'value'
    | 'onChangeText'
    | 'onBlur'
    | 'secureTextEntry'
    | 'keyboardType'
    | 'autoCapitalize'
    | 'autoComplete'
    | 'textContentType'
    | 'editable'
  > {
  label: string;
  hasError?: boolean;
  testID?: string;
}

/**
 * Field row inside `AccountEditSheet`: 10.5px bold label above a 14.5px bold input,
 * with a left-side eye toggle for password fields and no inline error message below.
 */
export function SheetField({
  label,
  hasError = false,
  secureTextEntry = false,
  testID,
  ...inputProps
}: SheetFieldProps) {
  const styles = useStyles();
  const { t, i18n } = useTranslation('common');
  const [revealed, setRevealed] = useState(false);

  return (
    <View
      style={[styles.fieldBox, hasError && styles.fieldBoxError]}
      testID={testID ? `${testID}-box` : undefined}
    >
      <Text style={[styles.fieldLabel, hasError && styles.fieldLabelError]}>{label}</Text>
      <View style={styles.fieldInputRow}>
        <RNTextInput
          {...inputProps}
          testID={testID}
          secureTextEntry={secureTextEntry && !revealed}
          accessibilityLabel={label}
          placeholderTextColor={LABEL_COLOR}
          selectionColor={TEXT_PRIMARY}
          style={[
            styles.fieldInput,
            {
              textAlign: secureTextEntry
                ? 'left'
                : i18n.dir() === 'rtl'
                  ? 'right'
                  : 'left',
            },
          ]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(revealed ? 'passwordToggle.hide' : 'passwordToggle.show')}
            hitSlop={10}
            onPress={() => setRevealed((r) => !r)}
            style={styles.eyeButton}
          >
            <Icon name={revealed ? 'eyeClosed' : 'eye'} size={18} color={LABEL_COLOR} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    backgroundColor: SCRIM_BG,
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: SHEET_BG,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.09)',
    paddingTop: 10,
    paddingHorizontal: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -22 },
    shadowOpacity: 0.65,
    shadowRadius: 60,
    elevation: 24,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  title: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_PRIMARY,
    textAlign: 'left',
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(242,109,109,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(242,109,109,0.35)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 11.5,
    color: ERROR_TEXT,
    textAlign: 'left',
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    gap: 10,
    paddingBottom: 14,
  },
  footerNote: {
    fontFamily: t.fontFamily,
    fontSize: 11.5,
    color: LABEL_COLOR,
    textAlign: 'left',
    marginBottom: 12,
  },
  fieldBox: {
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.11)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  fieldBoxError: {
    borderColor: 'rgba(242,109,109,0.55)',
    backgroundColor: 'rgba(242,109,109,0.07)',
  },
  fieldLabel: {
    fontFamily: t.fontFamily,
    fontSize: 10.5,
    fontWeight: '700',
    color: LABEL_COLOR,
    textAlign: 'left',
  },
  fieldLabelError: {
    color: ERROR_COLOR,
  },
  fieldInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fieldInput: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 14.5,
    fontWeight: '700',
    color: TEXT_PRIMARY,
    padding: 0,
    margin: 0,
    minHeight: 24,
  },
  eyeButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    width: '100%',
    height: 50,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savePressed: {
    opacity: 0.9,
  },
  saveContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveLabel: {
    fontFamily: t.fontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: SAVE_TEXT,
  },
}));

