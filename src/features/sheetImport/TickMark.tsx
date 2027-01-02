import { View } from 'react-native';

import { Icon } from '@/components/Icon';
import { createStyles, icon, spacing, useColors } from '@/theme/tokens';

/** The import lists' checkbox as it looks; what is pressed around it says so to a screen reader. */
export function TickMark({ ticked, blocked = false }: { ticked: boolean; blocked?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View
      style={[
        styles.box,
        {
          borderColor: ticked ? colors.primary : colors.borderStrong,
          backgroundColor: ticked ? colors.primary : undefined,
          opacity: blocked ? 0.4 : 1,
        },
      ]}
    >
      {ticked ? (
        <Icon name="check" size={icon.size - spacing.space3} color={colors.primaryText} />
      ) : null}
    </View>
  );
}

const useStyles = createStyles(() => ({
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
