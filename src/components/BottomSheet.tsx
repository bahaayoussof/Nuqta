import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScrollView } from './AppScrollView';
import { Button } from './Button';
import { Card } from './Card';
import { FadeIn } from './FadeIn';
import { Icon } from './Icon';
import { useCentredWords } from './opticalCentring';

import {
  createStyles,
  elevation,
  radius,
  SheetScope,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

export interface SheetAction {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}

/**
 * The app's one modal surface (DESIGN.md §22): every picker, form, confirmation and notice opens in
 * it. Scrim, sheet at the bottom with a decorative handle, header (title + optional subtitle, round
 * close at the end), the caller's content, then the footer: one filled primary, an outlined
 * secondary, outlined extra choices, a plain cancel. ✕, Android back, a scrim tap and cancel all
 * call `onClose`.
 */
// ponytail: no drag-to-dismiss (would need a gesture library); the handle is decorative only.
export interface BottomSheetProps {
  visible: boolean;
  title: string;
  /** A smaller title (the update sheet: Zaki, Dec 26). */
  smallTitle?: boolean;
  /** Less room above and below a list you choose from (Zaki, Dec 31). */
  compact?: boolean;
  /** Small muted text beside the title, on its line (What's new: the version). */
  titleNote?: string;
  /** A small icon at the title's start, centred on its first line (export: saved or not). */
  titleIcon?: ReactNode;
  /** When given, the title fades in over this long (ms) each time its words change (export). */
  titleFadeMs?: number;
  subtitle?: string;
  /**
   * The title centred, with no ✕ (the notifications ask: Zaki, Dec 28). Its cancel button,
   * Android back and a scrim tap still close it.
   */
  centredTitle?: boolean;
  closeAccessibilityLabel: string;
  onClose: () => void;
  /** The body; it sits in one card under the header and scrolls inside it. */
  children?: ReactNode;
  /** False for a body that is already a card of its own (a form, a receipt): no card in a card. */
  card?: boolean;
  /** Between the header and the card, outside it (a picker's search). */
  above?: ReactNode;
  /**
   * A body that is only a paragraph (restore, unlink, conflict): the card holds it, 16px inner
   * padding. A sheet with rows puts its explanation in `subtitle` instead; its card holds rows.
   */
  message?: string;
  /**
   * The sheet takes its full 90% height and the content its own scrolling (a virtualized list, a
   * form with its own pinned save; inside the default scroll view a list would render every row).
   * `content`: the same, but only as tall as the content needs, up to that 90%.
   */
  fill?: boolean | 'content';
  /**
   * False when the content scrolls by itself (a virtualized list) in a sheet that still takes only
   * the height it needs, up to the usual cap.
   */
  scrolls?: boolean;
  /** The one filled button. `destructive` fills it red. */
  primaryAction?: SheetAction & { tone?: 'default' | 'destructive' };
  secondaryAction?: SheetAction;
  /** More than two choices: stacked outlined rows above cancel, each with an optional hint. */
  extraActions?: (SheetAction & { hint?: string; tone?: 'default' | 'destructive' })[];
  /** A confirm of its own in place of `primaryAction` (delete account's hold button). */
  confirm?: ReactNode;
  /** Plain text button, the lightest action; calls `onClose`. */
  cancelLabel?: string;
  cancelDisabled?: boolean;
  /** Space between the body and the footer, when the default 20 is too much (export result). */
  footerGap?: number;
  /** Localized failure shown above the footer; the sheet stays open. */
  errorText?: string | null;
}

const SLIDE_MS = 250;
const FADE_MS = 200;

export function BottomSheet({
  visible,
  title,
  smallTitle = false,
  compact = false,
  titleNote,
  titleIcon,
  titleFadeMs,
  subtitle,
  centredTitle = false,
  closeAccessibilityLabel,
  onClose,
  children,
  card = true,
  above,
  message,
  fill = false,
  scrolls = true,
  primaryAction,
  secondaryAction,
  extraActions,
  confirm,
  cancelLabel,
  cancelDisabled = false,
  footerGap,
  errorText,
}: BottomSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  const shadow = elevation.sheet[useElevationScheme()];
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { i18n } = useTranslation();
  // The title beside the ✕ and its icon; the sizes are `styles.title`'s and `titleSmall`'s.
  const centredHeading = useCentredWords(smallTitle ? 17 : 18)(title);

  // While an action runs, nothing closes the sheet (Back, a tap outside, ✕): if it fails, its error
  // shows here and nowhere else (audit Dec 24, #32).
  const busy = Boolean(
    cancelDisabled ||
    primaryAction?.loading ||
    secondaryAction?.loading ||
    extraActions?.some((action) => action.loading),
  );
  const close = () => {
    if (!busy) onClose();
  };

  // The Modal stays up after `visible` turns false until the sheet has slid out.
  const [rendered, setRendered] = useState(visible);
  if (visible && !rendered) setRendered(true);
  const [backdrop] = useState(() => new Animated.Value(0));
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!rendered) return;
    const to = visible ? 1 : 0;
    const animation = Animated.parallel([
      Animated.timing(backdrop, { toValue: to, duration: FADE_MS, useNativeDriver: true }),
      Animated.timing(slide, { toValue: to, duration: SLIDE_MS, useNativeDriver: true }),
    ]);
    animation.start(({ finished }) => {
      if (finished && !visible) setRendered(false);
    });
    return () => animation.stop();
  }, [visible, rendered, backdrop, slide]);

  const heading = (
    <Text
      accessibilityRole="header"
      style={[
        styles.title,
        smallTitle && styles.titleSmall,
        centredTitle && styles.titleCentred,
        { color: colors.textPrimary },
      ]}
    >
      {title}
    </Text>
  );

  const hasFooter = Boolean(
    primaryAction || secondaryAction || extraActions?.length || confirm || cancelLabel || errorText,
  );
  const bottomPadding = insets.bottom + (compact ? spacing.space3 : spacing.space6);
  const hasBody = Boolean(children || message);
  // One action and cancel: side by side. Three or more actions stack, cancel plain at the bottom.
  const pair = Boolean(
    primaryAction && cancelLabel && !secondaryAction && !extraActions?.length && !confirm,
  );
  const primaryButton = (buttonHeight?: number) =>
    primaryAction ? (
      <Button
        label={primaryAction.label}
        variant={primaryAction.tone === 'destructive' ? 'destructive' : 'primary'}
        height={buttonHeight}
        onPress={primaryAction.onPress}
        loading={primaryAction.loading}
        disabled={primaryAction.disabled}
      />
    ) : null;

  const body =
    fill || !scrolls ? (
      children
    ) : (
      <AppScrollView keyboardShouldPersistTaps="handled">
        {message ? (
          <View style={styles.message}>
            <Text style={[styles.messageText, { color: colors.textSecondary }]}>{message}</Text>
          </View>
        ) : null}
        {children}
      </AppScrollView>
    );

  const footer = hasFooter ? (
    <View
      style={[
        styles.footer,
        (fill || hasBody) && styles.footerAfterBody,
        (fill || hasBody) && footerGap !== undefined ? { marginTop: footerGap } : null,
        !fill && { paddingBottom: bottomPadding },
      ]}
    >
      {errorText ? (
        <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
          {errorText}
        </Text>
      ) : null}
      {pair && cancelLabel ? (
        // Cancel at the row start (right in Arabic), the one action at its end.
        <View style={styles.pair}>
          <View style={styles.pairSlot}>
            <Button
              label={cancelLabel}
              variant="outline"
              height={PAIR_HEIGHT}
              onPress={onClose}
              disabled={cancelDisabled}
            />
          </View>
          <View style={styles.pairSlot}>{primaryButton(PAIR_HEIGHT)}</View>
        </View>
      ) : primaryAction ? (
        primaryButton()
      ) : null}
      {confirm}
      {secondaryAction ? (
        <Button
          label={secondaryAction.label}
          variant="secondary"
          onPress={secondaryAction.onPress}
          loading={secondaryAction.loading}
          disabled={secondaryAction.disabled}
        />
      ) : null}
      {extraActions?.map((action) => (
        <View key={action.label} style={styles.extra}>
          <Button
            label={action.label}
            variant={action.tone === 'destructive' ? 'destructive-outline' : 'secondary'}
            onPress={action.onPress}
            loading={action.loading}
            disabled={action.disabled}
          />
          {action.hint ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>{action.hint}</Text>
          ) : null}
        </View>
      ))}
      {cancelLabel && !pair ? (
        <Button label={cancelLabel} variant="plain" onPress={onClose} disabled={cancelDisabled} />
      ) : null}
    </View>
  ) : null;

  // A Modal is its own native root, so it does not inherit the app's layout direction.
  return (
    <Modal visible={rendered} transparent animationType="none" onRequestClose={close}>
      {/* 005 D5: a Modal window is not resized for the keyboard on Android, so a focused search
          field hid the picker results under it — lift the sheet above the keyboard. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.root, { direction: i18n.dir() }]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: backdrop }]}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
            onPress={close}
            accessible={false}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            fill && styles.fillCap,
            fill === true && styles.fill,
            {
              backgroundColor: colors.sheetSurface,
              paddingBottom: fill ? insets.bottom : hasFooter ? 0 : bottomPadding,
              transform: [
                { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) },
              ],
              ...shadow,
            },
          ]}
        >
          <View
            style={[
              styles.handle,
              compact && styles.handleCompact,
              { backgroundColor: colors.sheetHandle },
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <View style={[styles.header, compact && styles.headerCompact]}>
            <View style={styles.headerRow}>
              {titleIcon ? (
                <View
                  style={styles.titleIcon}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {titleIcon}
                </View>
              ) : null}
              <View
                style={[
                  styles.titleBox,
                  titleNote ? styles.titleWithNote : null,
                  centredTitle ? styles.titleBoxCentred : centredHeading,
                ]}
              >
                {titleFadeMs ? (
                  <FadeIn key={title} duration={titleFadeMs}>
                    {heading}
                  </FadeIn>
                ) : (
                  heading
                )}
                {titleNote ? (
                  <Text style={[styles.titleNote, { color: colors.textMuted }]}>{titleNote}</Text>
                ) : null}
              </View>
              {centredTitle ? null : (
                <Pressable
                  onPress={close}
                  accessibilityRole="button"
                  accessibilityLabel={closeAccessibilityLabel}
                  hitSlop={spacing.space2}
                  accessibilityState={{ disabled: busy }}
                  // Faded while it can't close (an export saving, a delete running).
                  style={[styles.close, busy && styles.closeBusy]}
                >
                  <Icon name="close" size={spacing.space4 + 2} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
            ) : null}
          </View>
          {/* 005 D5: a 430-person picker grew past the screen and pushed the header (close,
              search) off it — the sheet is capped and its content scrolls under the header,
              inside the card. */}
          {hasBody ? (
            <SheetScope.Provider value>
              <View style={fill === true ? styles.fillBody : styles.body}>
                {above ? <View style={styles.above}>{above}</View> : null}
                {card ? (
                  <Card style={[styles.card, fill === true && styles.cardFill]}>{body}</Card>
                ) : (
                  body
                )}
              </View>
            </SheetScope.Provider>
          ) : null}
          {footer}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const CLOSE_SIZE = spacing.space8;
const TITLE_LINE = 26;
const PAIR_HEIGHT = 48;

const useStyles = createStyles((t) => ({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '80%',
    paddingTop: spacing.space3,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  body: {
    flexShrink: 1,
    gap: spacing.space4,
  },
  fillCap: {
    maxHeight: '90%',
  },
  fill: {
    height: '90%',
  },
  fillBody: {
    flex: 1,
    gap: spacing.space4,
  },
  above: {
    paddingHorizontal: spacing.space4,
  },
  // The body's one card: full width minus the sheet's side padding, no padding of its own.
  card: {
    marginHorizontal: spacing.space4,
    flexShrink: 1,
  },
  cardFill: {
    flex: 1,
  },
  handle: {
    alignSelf: 'center',
    width: spacing.space10,
    height: spacing.space1,
    borderRadius: radius.full,
    marginBottom: spacing.space5,
  },
  header: {
    paddingHorizontal: spacing.space4,
    marginBottom: spacing.space4,
  },
  handleCompact: {
    marginBottom: spacing.space2,
  },
  headerCompact: {
    marginBottom: spacing.space3,
  },
  // Title and ✕ only: the subtitle sits under the whole row, so it never pushes the ✕ down.
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space3,
  },
  // Right in Arabic through the layout direction, not `textAlign: 'right'` (bug-035: under the
  // root `direction: rtl` an explicit textAlign put Arabic text at the far edge).
  titleIcon: {
    height: TITLE_LINE,
    justifyContent: 'center',
    marginEnd: -spacing.space1,
  },
  titleBox: {
    flex: 1,
    alignItems: 'flex-start',
  },
  titleBoxCentred: {
    alignItems: 'center',
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: 18,
    lineHeight: TITLE_LINE,
    fontWeight: t.typography.headline.fontWeight,
  },
  titleCentred: {
    textAlign: 'center',
  },
  // The same line height, so the ✕ stays centred on it.
  titleSmall: {
    fontSize: 17,
  },
  // Baselines line up; a note that does not fit beside the title (large fonts) goes under it.
  titleWithNote: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: spacing.space2,
  },
  titleNote: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  subtitle: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  // Centred on the title's first line, also when the title wraps.
  close: {
    width: CLOSE_SIZE,
    height: CLOSE_SIZE,
    marginTop: (TITLE_LINE - CLOSE_SIZE) / 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBusy: {
    opacity: 0.35,
  },
  footer: {
    paddingHorizontal: spacing.space4,
    gap: spacing.space3,
  },
  footerAfterBody: {
    marginTop: spacing.space5,
  },
  pair: {
    flexDirection: 'row',
    gap: spacing.space3,
  },
  pairSlot: {
    flex: 1,
  },
  // Start-aligned through the layout direction (bug-035), not `textAlign`.
  message: {
    padding: spacing.space4,
    alignItems: 'flex-start',
  },
  messageText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  extra: {
    gap: spacing.space1,
  },
  hint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
  error: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    alignSelf: 'flex-start',
  },
}));
