import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { createStyles, elevation, radius, useElevationScheme } from '@/theme/tokens';

/** Proportions of the approved drawing (Zaki, Dec 29), against the button's diameter. */
const GAP = 0.17;
const HEIGHT = 0.81;
const MIN_WIDTH = 2.2;

/**
 * The pinched neck between a 56dp button and the label, from the button's side (x 0) to the label's.
 * Its two ends lie inside the circle and inside the label's round cap, on their own tangents, and
 * its thinnest part is 0.4 of the button.
 */
const NECK = { from: 23, width: 21, height: 32 };
const NECK_PATH =
  'M0 0 C3 4.3 5.5 4.8 9 4.8 L14 4.8 C16.5 4.8 18 3 21 0 L21 32 C18 29 16.5 27.2 14 27.2 ' +
  'L9 27.2 C5.5 27.2 3 27.7 0 32 Z';

/** Long enough for the tour that was on top to fade away first. */
const DELAY_MS = 300;

/**
 * A label that grows out of the add button, tied to it by a short knot: Home's "add from here"
 * while nothing has been added. It springs out once, then stays; still from the start when the
 * phone's "remove animations" setting is on. `children` is the button itself, drawn between the
 * label (which starts out hidden behind it) and the neck (which covers the two shadows).
 */
export function FabLabel({
  text,
  size,
  offset,
  color,
  textColor,
  onPress,
  children,
}: {
  text: string;
  size: number;
  offset: number;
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
  // The neck follows the label's near end, so it appears as the label leaves the button.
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
            bottom: offset + (size - height) / 2,
            end: offset + size + gap,
            height,
            minWidth: size * MIN_WIDTH,
            backgroundColor: color,
            opacity: width === 0 ? 0 : 1,
            transform: [
              { translateX: out.interpolate({ inputRange: [0, 1], outputRange: [toButton, 0] }) },
              { scale: out.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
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
            bottom: offset + (size - NECK.height) / 2,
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
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  pressed: {
    opacity: 0.7,
  },
  text: {
    fontFamily: t.fontFamily,
    fontSize: 17,
    fontWeight: '700',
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
