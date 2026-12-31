import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { textDirection } from '@/lib/bidi';
import { createStyles, heroCard, spacing, useElevationScheme } from '@/theme/tokens';

import { Icon } from './Icon';
import { IconWords } from './IconWords';

/** A closed note's lines. */
const NOTE_LINES = 2;

/**
 * The user's note, last in a hero card (Zaki, Dec 24): the person's and the occasion's. Two lines
 * until tapped; opening a long one only grows the card downward, so nothing above it moves. Nothing
 * at all without a note. `style` gives its place in the card.
 *
 * `open` with `onOpenChange` lets the screen around it open and close it. `repeated`: the whole note
 * is also in a field of the screen, so a screen reader passes over a short one; a long one stays
 * reachable, since it can be pressed.
 */
export function HeroNote({
  text,
  style,
  open: openFromOutside,
  onOpenChange,
  repeated = false,
}: {
  text: string | null | undefined;
  style?: StyleProp<ViewStyle>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  repeated?: boolean;
}) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const tone = heroCard[useElevationScheme()].text;
  // Two lines until tapped: a long note could not be read here at all (audit Dec 24, #30).
  const [openHere, setOpenHere] = useState(false);
  const open = openFromOutside ?? openHere;
  // Longer than that: only then "More" shows and the note answers to a tap (Zaki, Dec 24).
  const [long, setLong] = useState<boolean | null>(null); // null until measured

  const note = text?.trim();
  if (!note) return null;
  const skipped = repeated && !long;
  return (
    <Pressable
      onPress={() => {
        setOpenHere(!open);
        onOpenChange?.(!open);
      }}
      disabled={long === false}
      accessibilityRole={long === false ? undefined : 'button'}
      accessibilityLabel={note}
      accessibilityState={long === false ? undefined : { expanded: open }}
      accessibilityElementsHidden={skipped}
      importantForAccessibility={skipped ? 'no-hide-descendants' : 'auto'}
      hitSlop={spacing.space2}
      // The note's own language decides its side; the icon and "More" go with it.
      style={[styles.row, style, { direction: textDirection(note, i18n.dir()) }]}
    >
      <View style={styles.icon}>
        <Icon name="note" size={14} color={tone.icon} />
      </View>
      <View style={styles.body}>
        <IconWords
          style={[styles.text, { color: tone.label }]}
          numberOfLines={open ? undefined : NOTE_LINES}
          ellipsizeMode="tail"
        >
          {note}
        </IconWords>
        {/* The whole note, unseen: a Text cut at two lines cannot say that there was more. */}
        <Text
          testID="hero-note-measure"
          style={[styles.text, styles.measure]}
          onTextLayout={(e) => setLong(e.nativeEvent.lines.length > NOTE_LINES)}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          {note}
        </Text>
        {long ? (
          <Text style={[styles.toggle, { color: tone.label }]}>
            {t(open ? 'common:note.less' : 'common:note.more')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  icon: {
    marginTop: 2,
  },
  body: {
    flex: 1,
    alignItems: 'flex-start',
  },
  text: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
  },
  measure: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    opacity: 0,
  },
  // At the side opposite the text: left under an Arabic note, right under an English one (Zaki,
  // Dec 24). The note's own grey, set apart by its weight and its side.
  toggle: {
    alignSelf: 'flex-end',
    marginTop: spacing.space1,
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
}));
