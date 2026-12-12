import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, PanResponder, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { Icon, type IconName } from './Icon';
import { createStyles, elevation, radius, spacing, useElevationScheme } from './tokens';

/**
 * Shared four-state Toast primitive. Dark rounded card with a slanted leading-edge accent
 * clipped by the card's corner, a circular state-colored badge holding the matching Solar
 * icon, a bold title, and a body line. Supports horizontal swipe-to-dismiss (either direction)
 * and a `dismiss` accessibility action.
 *
 * Purely presentational and controlled by the caller via `visible`. Callers own show/hide
 * timing (e.g. `useMutationToast` / `useTimedFlag`) and positioning.
 */
export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastProps {
  visible: boolean;
  message: string;
  /** Bold title line; defaults to the localized state label when omitted. */
  title?: string;
  variant?: ToastVariant;
  /** Optional callback fired when the user dismisses the toast via swipe or accessibility action. */
  onDismiss?: () => void;
}

const CARD_SURFACE = '#222F40';
const TITLE_COLOR = '#FFFFFF';
const BODY_COLOR = 'rgba(255, 255, 255, 0.78)';
const BADGE_SIZE = 40;
const ACCENT_WIDTH = 22;

const DRAG_THRESHOLD = 6;
const DISMISS_DISTANCE = 80;
const DISMISS_VELOCITY = 0.5;
const SWIPE_OUT_DISTANCE = 360;
const FADE_DISTANCE = 240;

const VARIANT_CONFIG: Record<ToastVariant, { color: string; icon: IconName }> = {
  success: { color: '#10B981', icon: 'check' },
  error: { color: '#EF4444', icon: 'close' },
  warning: { color: '#F59E0B', icon: 'alert' },
  info: { color: '#3B82F6', icon: 'info' },
};

export function Toast({ visible, message, title, variant = 'success', onDismiss }: ToastProps) {
  const styles = useStyles();
  const { t, i18n } = useTranslation('common');
  const elevationScheme = useElevationScheme();

  const [prevVisible, setPrevVisible] = useState(visible);
  const [dismissed, setDismissed] = useState(false);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setDismissed(false);
    }
  }

  const [translateX] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (visible) {
      translateX.setValue(0);
      opacity.setValue(1);
    }
  }, [visible, translateX, opacity]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gestureState) =>
          Math.abs(gestureState.dx) > DRAG_THRESHOLD &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_evt, gestureState) => {
          translateX.setValue(gestureState.dx);
          opacity.setValue(Math.max(0.25, 1 - Math.abs(gestureState.dx) / FADE_DISTANCE));
        },
        onPanResponderRelease: (_evt, gestureState) => {
          const shouldDismiss =
            Math.abs(gestureState.dx) >= DISMISS_DISTANCE ||
            Math.abs(gestureState.vx) >= DISMISS_VELOCITY;
          if (shouldDismiss) {
            const dir =
              gestureState.dx !== 0
                ? Math.sign(gestureState.dx)
                : Math.sign(gestureState.vx) || 1;
            Animated.parallel([
              Animated.timing(translateX, {
                toValue: dir * SWIPE_OUT_DISTANCE,
                duration: 180,
                useNativeDriver: true,
              }),
              Animated.timing(opacity, {
                toValue: 0,
                duration: 180,
                useNativeDriver: true,
              }),
            ]).start(({ finished }) => {
              if (finished) {
                setDismissed(true);
                onDismiss?.();
              }
            });
          } else {
            Animated.parallel([
              Animated.spring(translateX, {
                toValue: 0,
                useNativeDriver: true,
              }),
              Animated.timing(opacity, {
                toValue: 1,
                duration: 150,
                useNativeDriver: true,
              }),
            ]).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.parallel([
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
            }),
            Animated.timing(opacity, {
              toValue: 1,
              duration: 150,
              useNativeDriver: true,
            }),
          ]).start();
        },
      }),
    [translateX, opacity, onDismiss],
  );

  if (!visible || dismissed) return null;

  const { color: accentColor, icon: iconName } = VARIANT_CONFIG[variant];
  const shadow = elevation.elevation1[elevationScheme];
  const isRtl = i18n.dir() === 'rtl';
  const resolvedTitle = title ?? t(`toast.${variant}`);

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.container,
        {
          backgroundColor: CARD_SURFACE,
          shadowColor: shadow.shadowColor,
          shadowOffset: shadow.shadowOffset,
          shadowOpacity: shadow.shadowOpacity,
          shadowRadius: shadow.shadowRadius,
          elevation: shadow.elevation,
          opacity,
          transform: [{ translateX }],
        },
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityActions={[{ name: 'dismiss', label: t('toast.dismiss') }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'dismiss') {
          setDismissed(true);
          onDismiss?.();
        }
      }}
    >
      <View pointerEvents="none" style={[styles.accent, isRtl && styles.accentRtl]}>
        <Svg width="100%" height="100%" viewBox="0 0 24 100" preserveAspectRatio="none">
          <Polygon points="0,0 24,0 8,100 0,100" fill={accentColor} />
        </Svg>
      </View>

      <View style={[styles.badge, { backgroundColor: accentColor }]}>
        <Icon name={iconName} size={20} color={TITLE_COLOR} />
      </View>

      <View style={styles.textBlock}>
        <Text style={[styles.title, { color: TITLE_COLOR }]} numberOfLines={1}>
          {resolvedTitle}
        </Text>
        <Text style={[styles.message, { color: BODY_COLOR }]} numberOfLines={2}>
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

const useStyles = createStyles((t) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    borderRadius: radius.lg,
    overflow: 'hidden',
    paddingVertical: spacing.space3,
    paddingStart: spacing.space6,
    paddingEnd: spacing.space4,
  },
  accent: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    width: ACCENT_WIDTH,
  },
  accentRtl: {
    transform: [{ scaleX: -1 }],
  },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textBlock: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 2,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: '700',
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  message: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));

export default Toast;
