import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  TextInput as RNTextInput,
  Text,
  View,
  type TextInputProps as RNTextInputProps,
} from 'react-native';

import { Icon, type IconName } from './Icon';
import { createStyles, hairlineWidth, icon, radius, spacing, useColors } from './tokens';

/**
 * Shared TextInput primitive — base of the one shared input family (DESIGN.md §10).
 *
 * Default state has NO permanent visible border (approved resolution, 2026-09-16 — DESIGN.md is
 * authoritative over the Component Showcase's prose, which described MoneyInput/FormSelector as
 * bordered). A border/ring appears only for the focus and error states.
 *
 * `presentation="grouped"` is the DESIGN.md §10 grouped form surface row (Stitch
 * `add_edit_person`): caption label above, optional leading icon, no own surface — the parent
 * `FormGroup` provides it. `ltrDigits` keeps a phone number's digit order left-to-right while the
 * field stays aligned to the screen's start edge. A grouped `multiline` field is the notes variant
 * (icon on the first line, two lines minimum, regular weight). All are opt-in; the default
 * rendering is unchanged.
 *
 * A `secureTextEntry` field is left-aligned LTR in both languages, with an eye button at its right
 * edge (012): it shows or masks this field only, and its label says what the next press does.
 */
export type TextInputPresentation = 'default' | 'grouped';

export interface TextInputPrimitiveProps extends Pick<
  RNTextInputProps,
  | 'value'
  | 'onChangeText'
  | 'placeholder'
  | 'secureTextEntry'
  | 'keyboardType'
  | 'autoCapitalize'
  | 'autoComplete'
  | 'textContentType'
  | 'onBlur'
  | 'onFocus'
  | 'editable'
  | 'multiline'
> {
  label: string;
  errorText?: string;
  helperText?: string;
  accessibilityLabel?: string;
  presentation?: TextInputPresentation;
  /** Non-directional icon at the start of the value line (grouped presentation). */
  leadingIcon?: IconName;
  ltrDigits?: boolean;
}

export function TextInput({
  label,
  errorText,
  helperText,
  accessibilityLabel,
  onFocus,
  onBlur,
  presentation = 'default',
  leadingIcon,
  ltrDigits = false,
  placeholder,
  value,
  onChangeText,
  secureTextEntry = false,
  ...rest
}: TextInputPrimitiveProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation('common');
  const [isFocused, setIsFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [uncontrolledEmpty, setUncontrolledEmpty] = useState(true);
  const hasError = Boolean(errorText);
  const isControlled = value !== undefined;
  const isEmpty = isControlled ? value.length === 0 : uncontrolledEmpty;

  const borderColor = hasError ? colors.error : isFocused ? colors.focus : 'transparent';

  const field = (
    <View style={styles.inputWrapper}>
      <RNTextInput
        {...rest}
        secureTextEntry={secureTextEntry && !revealed}
        value={value}
        onChangeText={(text) => {
          if (!isControlled) setUncontrolledEmpty(text.length === 0);
          onChangeText?.(text);
        }}
        accessibilityLabel={accessibilityLabel ?? label}
        style={[
          styles.input,
          { color: colors.textPrimary },
          presentation === 'grouped' && !rest.multiline && styles.groupedInput,
          presentation === 'grouped' && rest.multiline && styles.groupedMultiline,
          // Pin the value to the screen's start edge: Android aligns by the value's first strong
          // character, so a Latin name in an RTL grouped row would jump to the far edge. With
          // `ltrDigits` the paragraph is LTR so a leading `+` stays before the digits.
          (presentation === 'grouped' || ltrDigits) && {
            textAlign: i18n.dir() === 'rtl' ? 'right' : 'left',
          },
          // A password is a Latin string read as one: left-aligned LTR in both languages.
          secureTextEntry && styles.secureInput,
        ]}
        onFocus={(e) => {
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          onBlur?.(e);
        }}
      />
      {isEmpty && placeholder ? (
        <View
          pointerEvents="none"
          style={[
            styles.placeholderOverlay,
            rest.multiline && styles.placeholderOverlayTop,
            ltrDigits && i18n.dir() === 'rtl' && styles.placeholderOverlayEnd,
          ]}
        >
          <Text
            numberOfLines={rest.multiline ? undefined : 1}
            style={[styles.placeholder, { color: colors.textMuted }]}
          >
            {placeholder}
          </Text>
        </View>
      ) : null}
    </View>
  );

  // Password row is LTR in both languages: text at the left, eye at the right, and the field's right
  // padding keeps the text clear of the eye.
  const input = secureTextEntry ? (
    <View style={[styles.secureRow, styles.ltr]}>
      <View style={styles.secureField}>{field}</View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(revealed ? 'passwordToggle.hide' : 'passwordToggle.show')}
        hitSlop={spacing.space3}
        onPress={() => setRevealed((r) => !r)}
      >
        <Icon
          name={revealed ? 'eyeClosed' : 'eye'}
          size={icon.size - spacing.space1}
          color={colors.textMuted}
        />
      </Pressable>
    </View>
  ) : (
    field
  );

  if (presentation === 'grouped') {
    return (
      <View style={[styles.groupedRow, { borderColor, borderWidth: hairlineWidth }]}>
        <Text style={[styles.groupedLabel, { color: colors.textMuted }]}>{label}</Text>
        <View style={[styles.valueLine, rest.multiline && styles.valueLineTop]}>
          {leadingIcon ? (
            <Icon name={leadingIcon} size={icon.size - spacing.space1} color={colors.textMuted} />
          ) : null}
          <View style={[styles.valueField, ltrDigits && styles.ltr]}>{input}</View>
        </View>
        {hasError ? (
          <Text style={[styles.helper, { color: colors.error }]}>{errorText}</Text>
        ) : helperText ? (
          <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor,
            borderWidth: hairlineWidth,
          },
          ltrDigits && styles.ltr,
        ]}
      >
        {input}
      </View>
      {hasError ? (
        <Text style={[styles.helper, { color: colors.error }]}>{errorText}</Text>
      ) : helperText ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  container: {
    gap: spacing.space1,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  field: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  inputWrapper: {
    position: 'relative',
  },
  secureRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secureField: {
    flex: 1,
    paddingRight: spacing.space2,
  },
  secureInput: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  input: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    padding: 0,
  },
  placeholderOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  placeholderOverlayTop: {
    justifyContent: 'flex-start',
  },
  placeholderOverlayEnd: {
    alignItems: 'flex-end',
  },
  placeholder: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  helper: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  groupedRow: {
    gap: spacing.space1,
    padding: spacing.space4,
    borderRadius: radius.md,
  },
  groupedLabel: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  valueLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
  },
  valueField: {
    flex: 1,
  },
  groupedInput: {
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  // Notes (`NotesInput`, DESIGN.md §10): icon on the first line, two lines minimum, text from the top.
  valueLineTop: {
    alignItems: 'flex-start',
  },
  groupedMultiline: {
    minHeight: t.typography.body.lineHeight * 2,
    textAlignVertical: 'top',
  },
  ltr: {
    direction: 'ltr',
  },
}));

export default TextInput;
