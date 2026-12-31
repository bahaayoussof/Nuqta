import { type ReactNode, useLayoutEffect, useRef } from 'react';
import {
  KeyboardAvoidingView,
  type ScrollViewInstance,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScrollView } from './AppScrollView';
import { Button } from './Button';
import { SaveAttempts } from './errorInView';
import { Icon, type IconName } from './Icon';
import { IconWords } from './IconWords';
import { createStyles, hairlineWidth, icon, radius, spacing, useColors } from '@/theme/tokens';

/**
 * Shared Add/Edit layout (DESIGN.md §10 `FormScreen`, Stitch `add_edit_person` /
 * `add_edit_occasion_unified_inputs`): decorative identity header, the caller's grouped fields
 * (`children`, a `FormGroup`), an info note, and the save button pinned to the bottom above the
 * keyboard. A save error shows above the button while not pending. Extracted from `PersonForm`
 * (B2 = A) with identical rendering.
 */
/**
 * Where a hero can stay. `room` is what the rest of the screen needs beside it: the header, a whole
 * field with its error, the save button and a keyboard.
 */
const HERO_STAYS = { room: 600, fontScale: 1.3 };
/** Closer to the top than this the hero is what is looked at: it grows downward. */
const KEEP_FIELDS = { minIndexForVisible: 1, autoscrollToTopThreshold: 1 };

export interface FormScreenProps {
  /** Identity header and info note: omitted together for forms without them (005 §26). */
  identityIcon?: IconName;
  identityCaption?: string;
  /**
   * In place of the identity header: a full-width one under the app header. It stays in view over
   * the scrolling fields, or scrolls with them where little room is left above the keyboard.
   */
  hero?: ReactNode;
  /**
   * The most the hero can take of the screen now. `Infinity` while it is opened to any length: it
   * then scrolls with the fields, from its top.
   */
  heroHeight?: number;
  note?: string;
  saveLabel: string;
  onSave: () => void;
  pending: boolean;
  errorText: string | null;
  /** How many times save was pressed: each press with a wrong field scrolls to that field. */
  attempts: number;
  children: ReactNode;
  /**
   * Inside a `BottomSheet` with `fill="content"` and `card={false}`: the fields' card and the save
   * button sit on the sheet itself, as tall as the form, scrolling once the sheet is at its cap.
   * The sheet itself moves above the keyboard and clears the gesture bar.
   */
  inSheet?: boolean;
}

export function FormScreen({
  identityIcon,
  identityCaption,
  hero,
  heroHeight = 0,
  note,
  saveLabel,
  onSave,
  pending,
  errorText,
  attempts,
  children,
  inSheet = false,
}: FormScreenProps) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const heroStays = height - heroHeight >= HERO_STAYS.room && fontScale < HERO_STAYS.fontScale;
  // A hero in the scroll that grows while a field under it is typed in would push that field behind
  // the keyboard. Only where it never stays: going into the scroll already keeps the fields' place.
  const keepFields =
    hero != null &&
    heroHeight !== Infinity &&
    (fontScale >= HERO_STAYS.fontScale || height < HERO_STAYS.room);
  const scroller = useRef<ScrollViewInstance>(null);
  // Going into the scroll moves nothing on the screen, as the scroll grows by what the hero leaves.
  // An opened hero is read from its top, wherever the fields were scrolled to.
  const stayed = useRef(heroStays);
  useLayoutEffect(() => {
    if (stayed.current && heroHeight === Infinity) {
      scroller.current?.scrollTo({ y: 0, animated: false });
    }
    stayed.current = heroStays;
  }, [heroStays, heroHeight]);

  // Edge-to-edge Android ignores adjustResize, so lift the pinned footer above the keyboard on both
  // platforms. The negative offset drops the footer's bottom inset while the keyboard covers it.
  return (
    <KeyboardAvoidingView
      style={inSheet ? styles.inSheet : styles.screen}
      behavior="padding"
      enabled={!inSheet}
      keyboardVerticalOffset={-insets.bottom}
    >
      {heroStays ? hero : null}
      <AppScrollView
        ref={scroller}
        contentContainerStyle={[styles.content, inSheet && styles.sheetContent]}
        keyboardShouldPersistTaps="handled"
        maintainVisibleContentPosition={keepFields ? KEEP_FIELDS : undefined}
      >
        {hero && !heroStays ? <View style={styles.heroInScroll}>{hero}</View> : null}
        {identityIcon ? (
          <View
            style={styles.identity}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={[styles.identityIcon, { backgroundColor: colors.surfaceSubtle }]}>
              <Icon
                name={identityIcon}
                size={icon.size + spacing.space2}
                color={colors.textSecondary}
              />
            </View>
            <Text style={[styles.caption, { color: colors.textMuted }]}>{identityCaption}</Text>
          </View>
        ) : null}

        <SaveAttempts.Provider value={attempts}>{children}</SaveAttempts.Provider>

        {note ? (
          <View style={styles.note}>
            <IconWords
              keepDeepTail
              icon={<Icon name="info" size={icon.size - spacing.space2} color={colors.textMuted} />}
              style={[styles.caption, styles.noteText, { color: colors.textMuted }]}
            >
              {note}
            </IconWords>
          </View>
        ) : null}
      </AppScrollView>

      <View
        style={[
          styles.footer,
          inSheet
            ? styles.sheetFooter
            : [
                styles.pageFooter,
                {
                  backgroundColor: colors.background,
                  borderTopColor: colors.divider,
                  paddingBottom: insets.bottom + spacing.space4,
                },
              ],
        ]}
      >
        {errorText && !pending ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.error }]}>
            {errorText}
          </Text>
        ) : null}
        <Button label={saveLabel} loading={pending} onPress={onSave} />
      </View>
    </KeyboardAvoidingView>
  );
}

const useStyles = createStyles((t) => ({
  screen: {
    flex: 1,
  },
  inSheet: {
    flexShrink: 1,
  },
  content: {
    gap: spacing.space4,
    padding: spacing.space4,
  },
  // From edge to edge and right under the app header.
  heroInScroll: {
    marginTop: -spacing.space4,
    marginHorizontal: -spacing.space4,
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingHorizontal: spacing.space1,
  },
  noteText: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  footer: {
    gap: spacing.space2,
    paddingHorizontal: spacing.space4,
  },
  pageFooter: {
    paddingTop: spacing.space4,
    borderTopWidth: hairlineWidth,
  },
  // The gaps every sheet has: 16 under its title (the header's own), 20 between the card and the
  // button (12 of it inside the scroll, so the card's shadow is not cut), 24 under the button.
  sheetContent: {
    paddingTop: 0,
    paddingBottom: spacing.space3,
  },
  sheetFooter: {
    paddingTop: spacing.space2,
    paddingBottom: spacing.space6,
  },
  error: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));
