import { Text, View } from 'react-native';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { createStyles, spacing, useColors } from '@/theme/tokens';

/**
 * The one empty / error / no-results state (DESIGN.md §21). A Solar icon (64, border token, no
 * circle), a title, an optional body and up to two actions, centred in whatever space the parent
 * gives it. The one action is always filled; a second action is outlined. `compact` is for a state
 * inside a card or a short sheet.
 */
export interface StateViewProps {
  icon: IconName;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
  secondaryAction?: { label: string; onPress: () => void };
  compact?: boolean;
}

export function StateView({
  icon,
  title,
  body,
  action,
  secondaryAction,
  compact = false,
}: StateViewProps) {
  const styles = useStyles();
  const colors = useColors();
  const buttonHeight = compact ? 42 : 46;

  return (
    <View style={[styles.root, compact && styles.rootCompact]}>
      <View style={[styles.column, compact && styles.columnCompact]}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name={icon} size={64} color={colors.borderStrong} />
        </View>
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={[styles.title, compact && styles.titleCompact, { color: colors.textPrimary }]}
        >
          {title}
        </Text>
        {body ? (
          <Text
            numberOfLines={2}
            style={[styles.body, compact && styles.bodyCompact, { color: colors.textMuted }]}
          >
            {body}
          </Text>
        ) : null}
        {action ? (
          <View style={styles.action}>
            <Button
              label={action.label}
              onPress={action.onPress}
              height={buttonHeight}
              borderRadius={13}
            />
          </View>
        ) : null}
        {secondaryAction ? (
          <View style={styles.secondary}>
            <Button
              label={secondaryAction.label}
              onPress={secondaryAction.onPress}
              variant="outline"
              height={buttonHeight}
              borderRadius={13}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  root: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.space8,
    paddingHorizontal: spacing.space6,
  },
  rootCompact: {
    paddingVertical: spacing.space6,
    paddingHorizontal: spacing.space4,
  },
  column: {
    width: '100%',
    maxWidth: 300,
    alignItems: 'center',
  },
  columnCompact: {
    maxWidth: 260,
  },
  title: {
    marginTop: spacing.space4,
    fontFamily: t.fontFamily,
    fontSize: 17,
    fontWeight: t.typography.headline.fontWeight,
    lineHeight: 24,
    textAlign: 'center',
  },
  titleCompact: {
    marginTop: spacing.space3,
    fontSize: 15,
    lineHeight: 22,
  },
  body: {
    marginTop: 8,
    fontFamily: t.fontFamily,
    fontSize: 12.5,
    lineHeight: 12.5 * 1.65,
    textAlign: 'center',
  },
  bodyCompact: {
    fontSize: 12,
    lineHeight: 12 * 1.65,
  },
  action: {
    alignSelf: 'stretch',
    marginTop: 22,
  },
  secondary: {
    alignSelf: 'stretch',
    marginTop: 12,
  },
}));
