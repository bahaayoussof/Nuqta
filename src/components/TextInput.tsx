import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TextInput as RNTextInput,
  Text,
  View,
  type TextInputProps as RNTextInputProps,
  useWindowDimensions,
} from 'react-native';

import { useErrorInView } from './errorInView';
import { useGroupEdgeRadii } from './groupEdge';
import { Icon, type IconName } from './Icon';
import { useCentredLabel } from './opticalCentring';
import {
  arabicDrop,
  createStyles,
  hairlineWidth,
  icon,
  latinDrop,
  radius,
  spacing,
  useColors,
  useLanguageTokens,
} from '@/theme/tokens';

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
 */
type TextInputPresentation = 'default' | 'grouped';

export interface TextInputPrimitiveProps extends Pick<
  RNTextInputProps,
  | 'value'
  | 'onChangeText'
  | 'placeholder'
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
  /** Replaces `leadingIcon` (grouped presentation): the phone field's country button. */
  leading?: ReactNode;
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
  leading,
  ltrDigits = false,
  placeholder,
  value,
  onChangeText,
  ...rest
}: TextInputPrimitiveProps) {
  const styles = useStyles();
  const colors = useColors();
  const { isArabic, typography } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  // Arabic words are drawn high, so a note's icon goes up to its first line's, at any text size.
  const noteIconShift = isArabic ? arabicDrop.noteWordsMiddle * fontScale - NOTE_ICON / 2 : 0;
  // One line beside an icon or a dial code. A note's icon sits on its first line and stays.
  const beside = presentation === 'grouped' && !rest.multiline && Boolean(leading ?? leadingIcon);
  const centredInput = useCentredLabel(typography.body.fontSize);
  // English typed words sit above their placeholder; beside an icon they come down to it.
  const typedDrop = !isArabic &&
    beside &&
    !leading && {
      transform: [{ translateY: latinDrop.typedBesideIcon }],
    };
  const centredPlaceholder = useCentredLabel(typography.secondary.fontSize);
  const edgeRadii = useGroupEdgeRadii();
  const { i18n } = useTranslation();
  const [isFocused, setIsFocused] = useState(false);
  const [uncontrolledEmpty, setUncontrolledEmpty] = useState(true);
  const hasError = Boolean(errorText);
  // Focusing a field scrolls to it already; only a hint that comes up after that asks again.
  const [focusedWithHint, setFocusedWithHint] = useState(false);
  const field = useErrorInView(
    errorText,
    isFocused && !focusedWithHint && !hasError && Boolean(helperText),
  );
  const isControlled = value !== undefined;
  const isEmpty = isControlled ? value.length === 0 : uncontrolledEmpty;

  const borderColor = hasError ? colors.error : isFocused ? colors.focus : 'transparent';

  const input = (
    <View style={styles.inputWrapper}>
      <RNTextInput
        {...rest}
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
          beside && centredInput,
          typedDrop,
          presentation === 'grouped' && rest.multiline && styles.groupedMultiline,
          // Pin the value to the screen's start edge: Android aligns by the value's first strong
          // character, so a Latin name in an RTL grouped row would jump to the far edge. With
          // `ltrDigits` the paragraph is LTR so a leading `+` stays before the digits.
          (presentation === 'grouped' || ltrDigits) && {
            textAlign: i18n.dir() === 'rtl' ? 'right' : 'left',
          },
        ]}
        onFocus={(e) => {
          setIsFocused(true);
          setFocusedWithHint(Boolean(helperText));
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
            style={[styles.placeholder, { color: colors.textMuted }, beside && centredPlaceholder]}
          >
            {placeholder}
          </Text>
        </View>
      ) : null}
    </View>
  );

  if (presentation === 'grouped') {
    return (
      <View
        ref={field}
        style={[
          styles.groupedRow,
          edgeRadii,
          { backgroundColor: colors.surface, borderColor, borderWidth: hairlineWidth },
        ]}
      >
        <Text style={[styles.groupedLabel, { color: colors.textMuted }]}>{label}</Text>
        <View style={[styles.valueLine, rest.multiline && styles.valueLineTop]}>
          {leading ??
            (leadingIcon ? (
              <View
                testID="field-icon"
                style={rest.multiline && { transform: [{ translateY: noteIconShift }] }}
              >
                <Icon name={leadingIcon} size={NOTE_ICON} color={colors.textMuted} />
              </View>
            ) : null)}
          <View style={[styles.valueField, ltrDigits && styles.ltr]}>{input}</View>
        </View>
        {hasError ? (
          <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: colors.error }]}>
            {errorText}
          </Text>
        ) : helperText ? (
          <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View ref={field} style={styles.container}>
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
        <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: colors.error }]}>
          {errorText}
        </Text>
      ) : helperText ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

/** A leading icon's size. */
const NOTE_ICON = icon.size - spacing.space1;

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
