import { Text, useWindowDimensions, View } from 'react-native';

import { createStyles } from '@/theme/tokens';

/** The dot between type and date with its two spaces, at the caption's size. */
const SEPARATOR = 10;

/**
 * `type • date` under an occasion's name. Neither is ever cut: the date moves under the type when
 * the line is too short for both. Each part carries the dot before it, and the first of a line has
 * its dot cut away.
 */
export function OccasionCaption({
  type,
  date,
  color,
}: {
  type: string;
  date: string | null;
  color: string;
}) {
  const styles = useStyles();
  const separator = SEPARATOR * useWindowDimensions().fontScale;
  return (
    <View style={styles.clip}>
      <View style={[styles.parts, { marginStart: -separator }]}>
        {[type, date].filter(Boolean).map((part) => (
          <View key={part} style={styles.part}>
            <Text style={[styles.text, styles.dot, { width: separator, color }]}>•</Text>
            <Text style={[styles.text, styles.words, { color }]}>{part}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  clip: {
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  parts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  part: {
    flexDirection: 'row',
    maxWidth: '100%',
  },
  text: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  words: {
    flexShrink: 1,
  },
  dot: {
    textAlign: 'center',
  },
}));
