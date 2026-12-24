import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { Icon, type IconName } from './Icon';
import { createStyles, icon, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

/**
 * The label font draws its text body (baseline to the tops of the letters) above the centre of its
 * line box, so an icon centred on the line looked low next to a one-line label. Lift measured on
 * the phone (010 T016): Tajawal needs 0.16 em; the system font (English) is already centred, 0.
 */
const iconOpticalLiftEm = (fontFamily: string | undefined) => (fontFamily === 'Tajawal' ? 0.16 : 0);

/**
 * One row of the Settings list (DESIGN.md §35, specs/010-settings-screen/contracts/settings-ui.md
 * §1). Sits in a `FormGroup`. End of row: chevron (only with `onPress`), a read-only LTR `value`,
 * or a `trailing` element. `progress` draws the sync bar along the bottom edge.
 */
export interface SettingsRowProps {
  icon: IconName;
  /** Up to 2 lines, then wraps. */
  label: string;
  /** A second, smaller line under the label (backup status); in `warning` colour with `warning`. */
  caption?: string | null;
  /** Present → button + direction-aware chevron. */
  onPress?: () => void;
  /** Read-only end text (Version), LTR. */
  value?: string;
  /**
   * End element (appearance control, switch). Keeps its own width; when label + element no longer
   * fit (large font), it moves to its own line at the end instead of shrinking.
   */
  trailing?: ReactNode;
  /** Icon in `warning` (sync attention only). */
  warning?: boolean;
  /** Icon, label and chevron in `destructive` (delete account, export styling). */
  destructive?: boolean;
  /** 0–100 → 3 px bar on the bottom edge. */
  progress?: number;
  accessibilityLabel?: string;
  /** Label stays at design size at every phone font size (appearance row: stays on one line, owner). */
  designSizeText?: boolean;
  /** Fixed row height instead of the 44 px minimum (Account row: 78, owner Dec 18). */
  height?: number;
  /** Label on one line with an ellipsis instead of wrapping to two. */
  singleLine?: boolean;
}

export function SettingsRow({
  icon: iconName,
  label,
  caption,
  onPress,
  value,
  trailing,
  warning = false,
  destructive = false,
  progress,
  accessibilityLabel,
  designSizeText = false,
  height,
  singleLine = false,
}: SettingsRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  const { fontFamily, typography } = useLanguageTokens();
  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';
  const clampedProgress = progress !== undefined ? Math.min(100, Math.max(0, progress)) : undefined;
  const { fontScale: phoneFontScale } = useWindowDimensions();
  const fontScale = designSizeText ? 1 : phoneFontScale;
  const lineHeight = typography.bodyStrong.lineHeight * fontScale;
  // One line → icons line up with the label's text; label wrapped or control dropped to a second
  // line → no lift, icons stay centred on the whole row.
  const [multiLine, setMultiLine] = useState(false);
  const onContentLayout = (event: LayoutChangeEvent) =>
    setMultiLine(event.nativeEvent.layout.height > lineHeight * 1.5);
  const lift = multiLine
    ? undefined
    : {
        transform: [
          {
            translateY: -typography.bodyStrong.fontSize * fontScale * iconOpticalLiftEm(fontFamily),
          },
        ],
      };
  const labelText = (
    <Text
      style={[styles.label, { color: destructive ? colors.destructive : colors.textPrimary }]}
      numberOfLines={singleLine ? 1 : 2}
      allowFontScaling={!designSizeText}
    >
      {label}
    </Text>
  );

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? [label, caption, value].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.row,
        height !== undefined ? { height, paddingVertical: 0 } : null,
        // Read-only rows have no `disabled` (TalkBack would say "disabled") and no pressed style.
        pressed && onPress ? { backgroundColor: colors.surfaceSubtle } : null,
      ]}
    >
      <View style={lift}>
        <Icon
          name={iconName}
          size={icon.size - spacing.space1}
          color={destructive ? colors.destructive : warning ? colors.warning : colors.textSecondary}
        />
      </View>
      {trailing !== undefined && !onPress && value === undefined ? (
        // Label at its natural width, trailing element at its own width; when both don't fit
        // (large font) the trailing element wraps to a second line instead of squeezing.
        <View style={styles.wrapLine} onLayout={onContentLayout}>
          {labelText}
          <View style={styles.trailing}>{trailing}</View>
        </View>
      ) : (
        <>
          {/* `flex-start`, not stretch: RTL start alignment follows the app language (bug-035). */}
          <View style={styles.labelSlot} onLayout={onContentLayout}>
            {labelText}
            {caption ? (
              <Text
                style={[styles.caption, { color: warning ? colors.warning : colors.textSecondary }]}
              >
                {caption}
              </Text>
            ) : null}
          </View>
          {onPress ? (
            <View style={lift}>
              <Icon
                name={chevron}
                size={icon.size - spacing.space2}
                color={destructive ? colors.destructive : colors.textMuted}
              />
            </View>
          ) : value !== undefined ? (
            <Text style={[styles.value, { color: colors.textMuted }]}>{value}</Text>
          ) : null}
        </>
      )}
      {clampedProgress !== undefined ? (
        <View
          testID="sync-progress-bar"
          importantForAccessibility="no"
          style={[styles.progressTrack, { backgroundColor: colors.borderStrong }]}
        >
          <View
            style={[
              styles.progressFill,
              { width: `${clampedProgress}%`, backgroundColor: colors.focus },
            ]}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
  },
  labelSlot: {
    flex: 1,
    alignItems: 'flex-start',
  },
  wrapLine: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.space3,
    rowGap: spacing.space2,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    lineHeight: t.typography.bodyStrong.lineHeight,
    fontWeight: '500',
    flexShrink: 1,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  value: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    writingDirection: 'ltr',
  },
  // Never shrinks; `marginStart: 'auto'` keeps it at the row's end on either line.
  trailing: {
    flexShrink: 0,
    marginStart: 'auto',
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
}));
