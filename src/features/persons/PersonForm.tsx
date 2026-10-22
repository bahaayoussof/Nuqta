import { Check, HeartHandshake, Info, Phone, SquarePen, User } from 'lucide-react-native';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/design-system/Button';
import { FormGroup } from '@/design-system/FormGroup';
import { TextInput } from '@/design-system/TextInput';
import {
  fontFamily,
  hairlineWidth,
  icon,
  radius,
  spacing,
  typography,
  useColors,
} from '@/design-system/tokens';
import type { PersonInput } from '@/types/persons';

import { personFormOptions, type PersonFormValues } from './schemas';
import type { PersonsErrorKey } from './usePersons';

/**
 * The one Add/Edit Person form (DESIGN.md §32 + §10, Stitch `add_edit_person`): identity header,
 * name, optional phone, relationship (DA2) and notes (DA3) in one grouped surface, the balance
 * note, and the save button pinned to the bottom. A failed save keeps every value (FR-015).
 */
export interface PersonFormProps {
  initialValues?: PersonFormValues;
  onSubmit: (input: PersonInput) => void;
  pending: boolean;
  errorKey: PersonsErrorKey | null;
}

export function PersonForm({ initialValues, onSubmit, pending, errorKey }: PersonFormProps) {
  const { t } = useTranslation('persons');
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { control, handleSubmit } = useForm<PersonFormValues, unknown, PersonInput>({
    ...personFormOptions,
    defaultValues: initialValues ?? personFormOptions.defaultValues,
  });

  // Edge-to-edge Android ignores adjustResize, so lift the pinned footer above the keyboard on both
  // platforms. The negative offset drops the footer's bottom inset while the keyboard covers it.
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={-insets.bottom}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View
          style={styles.identity}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={[styles.identityIcon, { backgroundColor: colors.surfaceSubtle }]}>
            <User
              size={icon.size + spacing.space2}
              strokeWidth={icon.strokeWidth}
              color={colors.textSecondary}
            />
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t('form.identityCaption')}
          </Text>
        </View>

        <FormGroup>
          <Controller
            control={control}
            name="name"
            render={({ field, fieldState }) => (
              <TextInput
                presentation="grouped"
                leadingIcon={User}
                label={t('form.name')}
                placeholder={t('form.namePlaceholder')}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                errorText={fieldState.error?.message && t(fieldState.error.message)}
              />
            )}
          />
          <Controller
            control={control}
            name="phone"
            render={({ field, fieldState }) => (
              <TextInput
                presentation="grouped"
                leadingIcon={Phone}
                ltrDigits
                label={t('form.phone')}
                placeholder={t('form.phonePlaceholder')}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                errorText={fieldState.error?.message && t(fieldState.error.message)}
              />
            )}
          />
          <Controller
            control={control}
            name="relationship"
            render={({ field, fieldState }) => (
              <TextInput
                presentation="grouped"
                leadingIcon={HeartHandshake}
                label={t('form.relationship')}
                placeholder={t('form.relationshipPlaceholder')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                errorText={fieldState.error?.message && t(fieldState.error.message)}
              />
            )}
          />
          <Controller
            control={control}
            name="notes"
            render={({ field, fieldState }) => (
              <TextInput
                presentation="grouped"
                leadingIcon={SquarePen}
                multiline
                label={t('form.notes')}
                placeholder={t('form.notesPlaceholder')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                errorText={fieldState.error?.message && t(fieldState.error.message)}
              />
            )}
          />
        </FormGroup>

        <View style={styles.note}>
          <Info
            size={icon.size - spacing.space2}
            strokeWidth={icon.strokeWidth}
            color={colors.textMuted}
          />
          <Text style={[styles.caption, styles.noteText, { color: colors.textMuted }]}>
            {t('form.balanceNote')}
          </Text>
        </View>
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
        {errorKey && !pending ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
            {t(errorKey)}
          </Text>
        ) : null}
        <Button
          label={t('form.save')}
          icon={Check}
          loading={pending}
          onPress={handleSubmit(onSubmit)}
        />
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

export default PersonForm;
