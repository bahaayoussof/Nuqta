import { createContext, useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { skeletonBone, useElevationScheme } from '@/theme/tokens';

/** False while a load is still too short to show (`useSkeleton`): the bones keep their room. */
export const SkeletonShown = createContext(true);

/**
 * A grey shape where a piece of data will be. `line` is the line height of the text it stands for,
 * so the page does not move when the data arrives.
 */
export function Bone({
  width,
  height,
  line,
  radius = height / 2,
  style,
}: {
  width: number;
  height: number;
  line?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const shown = useContext(SkeletonShown);
  const scheme = useElevationScheme();
  const bone = (
    <View
      testID="bone"
      style={[
        {
          width,
          height,
          maxWidth: '100%',
          borderRadius: radius,
          backgroundColor: skeletonBone[scheme],
          opacity: shown ? 1 : 0,
        },
        style,
      ]}
    />
  );
  return line ? <View style={{ height: line, justifyContent: 'center' }}>{bone}</View> : bone;
}

/** The placeholder rows or cards of a list, read out as one "loading". */
export function SkeletonGroup({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const shown = useContext(SkeletonShown);
  const { t } = useTranslation('common');
  return (
    <View
      testID="skeleton"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('loading')}
      style={[{ opacity: shown ? 1 : 0 }, style]}
    >
      {children}
    </View>
  );
}
