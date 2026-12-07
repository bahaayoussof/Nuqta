import { Check, Info, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';
import { fontFamily, hairlineWidth, icon, radius, spacing, typography, useColors } from './tokens';

/**
 * Shared Add/Edit layout (DESIGN.md §10 `FormScreen`, Stitch `add_edit_person` /
 * `add_edit_occasion_unified_inputs`): decorative identity header, the caller's grouped fields
 * (`children`, a `FormGroup`), an info note, and the save button pinned to the bottom above the
 * keyboard. A save error shows above the button while not pending. Extracted from `PersonForm`
 * (B2 = A) with identical rendering.
 */
export interface FormScreenProps {
  /** Identity header and info note: omitted together for forms without them (005 §26). */
  identityIcon?: LucideIcon;
  identityCaption?: string;
  note?: string;
  saveLabel: string;
  onSave: () => void;
  pending: boolean;
  errorText: string | null;
  children: ReactNode;
}

export function FormScreen({
  identityIcon: IdentityIcon,
  identityCaption,
  note,
  saveLabel,
  onSave,
  pending,
  errorText,
  children,
}: FormScreenProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  // Edge-to-edge Android ignores adjustResize, so lift the pinned footer above the keyboard on both
  // platforms. The negative offset drops the footer's bottom inset while the keyboard covers it.
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={-insets.bottom}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {IdentityIcon ? (
          <View
            style={styles.identity}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={[styles.identityIcon, { backgroundColor: colors.surfaceSubtle }]}>
              <IdentityIcon
                size={icon.size + spacing.space2}
                strokeWidth={icon.strokeWidth}
                color={colors.textSecondary}
              />
            </View>
            <Text style={[styles.caption, { color: colors.textMuted }]}>{identityCaption}</Text>
          </View>
        ) : null}

        {children}

        {note ? (
          <View style={styles.note}>
            <Info
              size={icon.size - spacing.space2}
              strokeWidth={icon.strokeWidth}
              color={colors.textMuted}
            />
            <Text style={[styles.caption, styles.noteText, { color: colors.textMuted }]}>
              {note}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.divider,
            paddingBottom: insets.bottom + spacing.space4,
          },
        ]}
      >
        {errorText && !pending ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
            {errorText}
          </Text>
        ) : null}
        <Button label={saveLabel} icon={Check} loading={pending} onPress={onSave} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.space4,
    padding: spacing.space4,
  },
  identity: {
    alignItems: 'center',
    gap: spacing.space2,
    paddingVertical: spacing.space2,
  },
  identityIcon: {
    width: (icon.size + spacing.space2) * 2,
    height: (icon.size + spacing.space2) * 2,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingHorizontal: spacing.space1,
  },
  noteText: {
    flexShrink: 1,
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
  },
  footer: {
    gap: spacing.space2,
    paddingTop: spacing.space4,
    paddingHorizontal: spacing.space4,
    borderTopWidth: hairlineWidth,
  },
  error: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
  },
});

export default FormScreen;
