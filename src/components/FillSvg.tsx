import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';

export type FillSize = { width: number; height: number };

/**
 * An SVG background that covers its parent and keeps covering it when the parent changes size.
 *
 * With only `absoluteFill`, react-native-svg redraws on Android when its size changes but keeps the
 * shapes it resolved from `100%` at the old size, so a card that grew (a note opened) had no
 * background in its new part (Zaki's screenshot, Dec 24). A new `width` / `height` on the `Svg`
 * itself makes it resolve them again, so the measured size is passed on.
 */
export function FillSvg({
  children,
}: {
  children: ReactNode | ((size: FillSize | null) => ReactNode);
}) {
  const [size, setSize] = useState<FillSize | null>(null);
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((prev) =>
          prev && prev.width === width && prev.height === height ? prev : { width, height },
        );
      }}
    >
      <Svg width={size?.width ?? '100%'} height={size?.height ?? '100%'} accessible={false}>
        {typeof children === 'function' ? children(size) : children}
      </Svg>
    </View>
  );
}
