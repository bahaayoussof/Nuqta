import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { createStyles, elevation, radius, useElevationScheme } from '@/theme/tokens';

/** Proportions of the approved drawing (Zaki, Dec 29), against the button's diameter. */
const GAP = 3 / 113;
const HEIGHT = 0.81;
const MIN_WIDTH = 2.1;

/**
 * The pinched neck between a 56dp button and the label, from the button's side (x 0) to the label's.
 * Its two ends sit on the circle and on the label's round cap, along their own tangents, so there
 * is no corner at either; its thinnest part is 0.45 of the button.
 */
const NECK = { from: 22.3, width: 14.8, height: 33.8 };
const NECK_PATH =
  'M0 0 C1.8 2.4 3.4 4.3 6 4.3 L8.5 4.3 C11 4.3 13 1.6 14.8 0 L14.8 33.8 ' +
  'C13 32.2 11 29.5 8.5 29.5 L6 29.5 C3.4 29.5 1.8 31.4 0 33.8 Z';

/** Long enough for the tour that was on top to fade away first. */
const DELAY_MS = 300;

/**
 * A label that grows out of the add button, tied to it by a short knot: Home's "add here"
 * while nothing has been added. It springs out once, then stays; still from the start when the
 * phone's "remove animations" setting is on. `children` is the button itself, drawn between the
 * label (which starts out hidden behind it) and the neck (which covers the two shadows).
 */
export function FabLabel({
  text,
  size,
  offset,
  bottom,
  color,
  textColor,
  onPress,
  children,
}: {
  text: string;
  size: number;
  /** The button's distance from the end edge. */
  offset: number;
  /** The button's distance from the bottom: on a tab it stands above the tab bar. */
  bottom: number;
  color: string;
  textColor: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const scheme = useElevationScheme();
  const { i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';
  const [width, setWidth] = useState(0);
  const [out] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (width === 0) return;
    let animation: Animated.CompositeAnimation | undefined;
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (gone) return;
      if (reduce) return out.setValue(1);
      animation = Animated.spring(out, {
        toValue: 1,
        delay: DELAY_MS,
        stiffness: 180,
        damping: 18,
        mass: 1,
        useNativeDriver: true,
      });
      animation.start();
    });
    return () => {
      gone = true;
      animation?.stop();
    };
  }, [out, width]);

  const height = size * HEIGHT;
  const gap = size * GAP;
  // From the label's resting place back to the button's centre. The button sits on the end edge:
  // the left in Arabic, so "towards it" is leftwards there.
  const travel = size / 2 + gap + (width || size * MIN_WIDTH) / 2;
  const toButton = rtl ? -travel : travel;
  // The neck follows the label's near end, so it appears as the label leaves the button. The label
  // is at its full size from there on, which keeps the neck's end on its cap.
  const joined = 1 - NECK.width / travel;
  const stretch = out.interpolate({
    inputRange: [0, joined, 1, 2],
    outputRange: [0, 0, 1, 1 + travel / NECK.width],
  });
  const shadow = elevation.elevation1[scheme];

  return (
    <>
      <Animated.View
        testID="fab-label"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        // The same action as the button, which already says it: one control for a screen reader.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.pill,
          shadow,
          {
            bottom: bottom + (size - height) / 2,
            end: offset + size + gap,
            height,
            minWidth: size * MIN_WIDTH,
            backgroundColor: color,
            opacity: width === 0 ? 0 : 1,
            transform: [
              { translateX: out.interpolate({ inputRange: [0, 1], outputRange: [toButton, 0] }) },
              {
                scale: out.interpolate({
                  inputRange: [0, joined],
                  outputRange: [0.4, 1],
                  extrapolate: 'clamp',
                }),
              },
            ],
          },
        ]}
      >
        <Pressable
          onPress={onPress}
          accessible={false}
          style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        >
          <Animated.Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={[
              styles.text,
              {
                color: textColor,
                opacity: out.interpolate({
                  inputRange: [0.5, 1],
                  outputRange: [0, 1],
                  extrapolate: 'clamp',
                }),
              },
            ]}
          >
            {text}
          </Animated.Text>
        </Pressable>
      </Animated.View>
      {children}
      {/* Raised like the two it joins so it draws over their shadows; with no fill of its own it
          casts none. */}
      <Animated.View
        collapsable={false}
        pointerEvents="none"
        style={[
          styles.neck,
          {
            elevation: shadow.elevation,
            bottom: bottom + (size - NECK.height) / 2,
            end: offset + size / 2 + NECK.from,
            transformOrigin: rtl ? 'left' : 'right',
            transform: [{ scaleX: stretch }],
          },
        ]}
      >
        <View style={!rtl && styles.mirrored}>
          <Svg width={NECK.width} height={NECK.height}>
            <Path d={NECK_PATH} fill={color} />
          </Svg>
        </View>
      </Animated.View>
    </>
  );
}

const useStyles = createStyles((t) => ({
  pill: {
    position: 'absolute',
    borderRadius: radius.full,
  },
  press: {
    flex: 1,
    paddingHorizontal: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  pressed: {
    opacity: 0.7,
  },
  text: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  neck: {
    position: 'absolute',
    width: NECK.width,
    height: NECK.height,
  },
  mirrored: {
    transform: [{ scaleX: -1 }],
  },
}));
