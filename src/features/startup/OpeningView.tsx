import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { HomeLaunchSkeleton } from '@/features/home/HomeSkeleton';
import { isStarted } from '@/services/backup/deviceState';
import { useColors } from '@/theme/tokens';

/**
 * While the store opens. Past the start screen, Home comes next, so its skeleton is already drawn.
 * On a first run the start screen comes next, which has nothing to read: the plain background.
 */
export function OpeningView() {
  const colors = useColors();
  const [started, setStarted] = useState(false);
  useEffect(() => {
    let live = true;
    // A read that fails leaves the background: the store gate reports what is wrong.
    isStarted().then(
      (value) => live && setStarted(value),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  return started ? (
    <HomeLaunchSkeleton />
  ) : (
    <View style={{ flex: 1, backgroundColor: colors.background }} />
  );
}
