import { type ReactElement, useState } from 'react';
import { Keyboard, Text, useWindowDimensions, View } from 'react-native';

import { createStyles, spacing, useColors, useElevationScheme } from '@/theme/tokens';

import { HeroBackground, useHeroText } from './HeroBackground';
import { HeroNote } from './HeroNote';
import { Icon, type IconName } from './Icon';
import { useCentredHeroTitle } from './opticalCentring';

const TITLE_SIZE = 24;
const TITLE_LINE = 32;
const CAPTION_LINE = 16;
const PADDING = 24;
/** What is not filled in yet. */
const FADED = 0.35;
/** A closed note: two lines and "More" (`HeroNote`), with the gap above it. */
const NOTE = spacing.space3 + 3 * 17 + spacing.space1;

/** A two-line name and the caption, which the hero has room for from the start. */
const bareHeight = (fontScale: number) =>
  2 * PADDING + (2 * TITLE_LINE + CAPTION_LINE) * Math.max(1, fontScale) + spacing.space1;

/** The most the hero can take of the screen (`FormScreen`): an opened note can be any length. */
export const formHeroHeight = (hasNote: boolean, noteOpen: boolean) =>
  noteOpen ? Infinity : bareHeight(1) + (hasNote ? NOTE : 0);

/**
 * The note of a form's hero, open or closed. The keyboard and an opened note don't fit together, so
 * each one closes the other: `closeNote` is for the `onFocus` of every field typed in.
 */
export function useFormHeroNote() {
  const [noteOpen, setNoteOpen] = useState(false);
  return {
    noteOpen,
    onNoteOpenChange: (open: boolean) => {
      if (open) Keyboard.dismiss();
      setNoteOpen(open);
    },
    closeNote: () => setNoteOpen(false),
  };
}

export interface FormHeroProps {
  title: string;
  /** Faded, in place of an empty title. */
  titlePlaceholder: string;
  /** Under the title: text on one line, or the caller's own; nothing yet when empty. */
  caption: string | ReactElement | null;
  captionPlaceholder: string;
  icon: IconName;
  /** The icon is only a stand-in yet. */
  iconFaded: boolean;
  notes: string;
  noteOpen: boolean;
  onNoteOpenChange: (open: boolean) => void;
}

/**
 * What a form adds or edits as it is being written, at the top of the form (Zaki, Dec 25): an
 * occasion or a person. Each value takes the place of its faded stand-in the moment it is typed or
 * chosen, and the note comes last, as on their own pages. Only a picture of the fields below it, so
 * a screen reader passes over it, but for a long note, which can be opened. It is as tall as a title
 * of two lines from the start, so the fields never move while the title is typed, nor for a short
 * note under a title of one line.
 */
export function FormHero({
  title,
  titlePlaceholder,
  caption,
  captionPlaceholder,
  icon,
  iconFaded,
  notes,
  noteOpen,
  onNoteOpenChange,
}: FormHeroProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { strong } = useHeroText();
  const { width, fontScale } = useWindowDimensions();
  const minHeight = bareHeight(fontScale);
  const [size, setSize] = useState({ width, height: minHeight });
  const name = title.trim();
  const centred = useCentredHeroTitle(TITLE_SIZE);

  return (
    <View
      style={[
        styles.shell,
        {
          boxShadow: isDark ? '0 8px 20px rgba(0, 0, 0, 0.35)' : '0 2px 8px rgba(15, 23, 42, 0.05)',
        },
      ]}
    >
      <View
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setSize({ width: w, height: h });
        }}
        style={[
          styles.card,
          // Under the gradient, for the moment before it is drawn.
          { minHeight, backgroundColor: isDark ? '#121A24' : colors.heroEnd },
          isDark && styles.cardDark,
        ]}
      >
        <HeroBackground width={size.width} height={size.height} />
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.row}
        >
          <View style={[styles.identity, centred]}>
            <Text
              style={[styles.title, { color: strong }, !name && styles.faded]}
              numberOfLines={2}
            >
              {name || titlePlaceholder}
            </Text>
            {!caption ? (
              <Text style={[styles.caption, styles.faded, { color: strong }]}>
                {captionPlaceholder}
              </Text>
            ) : typeof caption === 'string' ? (
              // The small words sit on the glow, so not the hero's own grey.
              <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                {caption}
              </Text>
            ) : (
              caption
            )}
          </View>
          <View style={[styles.icon, iconFaded && styles.faded]}>
            <Icon name={icon} size={TITLE_LINE} color={strong} />
          </View>
        </View>
        {/* Mounted with each new note, so nothing of the last one's length is left. */}
        {notes.trim() ? (
          <HeroNote
            text={notes}
            style={styles.note}
            open={noteOpen}
            onOpenChange={onNoteOpenChange}
            repeated
          />
        ) : null}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  // Above the fields it is fixed over, so its shadow falls on them.
  shell: {
    zIndex: 1,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingHorizontal: PADDING,
    paddingVertical: PADDING,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardDark: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space4,
  },
  // `flex-start`: RTL start alignment follows the app language, not the text's first letter.
  identity: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: TITLE_SIZE,
    fontWeight: '700',
    lineHeight: TITLE_LINE,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  faded: {
    opacity: FADED,
  },
  icon: {
    flexShrink: 0,
  },
  note: {
    marginTop: spacing.space3,
  },
}));
