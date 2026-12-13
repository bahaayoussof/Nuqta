import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Icon } from './Icon';
import { createStyles, useColors, useElevationScheme } from './tokens';

const TOOTH_WIDTH = 13;
const TOOTH_HEIGHT = 11;
const CARD_RADIUS = 22;
const CARD_MARGIN_TOP = 26;
const CARD_MARGIN_HORIZONTAL = 18;
const PERFORATION_CIRCLE = 20;

export function buildTeethPath(width: number): string {
  const count = Math.max(1, Math.ceil(width / TOOTH_WIDTH));
  let d = '';
  for (let i = 0; i < count; i += 1) {
    const x = i * TOOTH_WIDTH;
    d += `M${x} 0 L${x + TOOTH_WIDTH / 2} ${TOOTH_HEIGHT} L${x + TOOTH_WIDTH} 0 Z `;
  }
  return d.trim();
}

export interface TransactionHeaderProps {
  title: string;
  variant: 'close' | 'back';
  onPress: () => void;
  accessibilityLabel: string;
}

export function TransactionHeader({
  title,
  variant,
  onPress,
  accessibilityLabel,
}: TransactionHeaderProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';

  const iconName = variant === 'close' ? 'close' : rtl ? 'arrowRight' : 'arrowLeft';
  const titleColor = isDark ? '#F4F7FB' : colors.textPrimary;

  return (
    <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={6}
        style={({ pressed }) => [
          styles.headerCircle,
          {
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surfaceSubtle,
            borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault,
            transform: [{ scale: pressed ? 0.95 : 1 }],
          },
        ]}
      >
        <Icon name={iconName} size={18} color={titleColor} />
      </Pressable>
      <Text style={[styles.headerTitle, { color: titleColor }]} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

export interface TransactionDirectionSegmentProps {
  value: 'RECEIVED' | 'PAID';
  onChange: (value: 'RECEIVED' | 'PAID') => void;
  receivedLabel: string;
  paidLabel: string;
  accessibilityLabel?: string;
}

export function TransactionDirectionSegment({
  value,
  onChange,
  receivedLabel,
  paidLabel,
  accessibilityLabel,
}: TransactionDirectionSegmentProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';

  const options: {
    key: 'RECEIVED' | 'PAID';
    label: string;
    dotColor: string;
    selectedBg: string;
    selectedBorder: string;
    selectedText: string;
  }[] = [
    {
      key: 'RECEIVED',
      label: receivedLabel,
      dotColor: isDark ? '#35D07F' : colors.received,
      selectedBg: isDark ? 'rgba(53, 208, 127, 0.15)' : colors.receivedSurface,
      selectedBorder: isDark ? 'rgba(53, 208, 127, 0.28)' : 'rgba(22, 163, 74, 0.25)',
      selectedText: isDark ? '#35D07F' : colors.received,
    },
    {
      key: 'PAID',
      label: paidLabel,
      dotColor: isDark ? '#F26D6D' : colors.paid,
      selectedBg: isDark ? 'rgba(242, 109, 109, 0.15)' : colors.paidSurface,
      selectedBorder: isDark ? 'rgba(242, 109, 109, 0.28)' : 'rgba(220, 38, 38, 0.25)',
      selectedText: isDark ? '#F26D6D' : colors.paid,
    },
  ];

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.segmentTrack,
        {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : colors.surfaceSubtle,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault,
        },
      ]}
    >
      {options.map((option) => {
        const isSelected = value === option.key;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            style={[
              styles.segmentItem,
              isSelected && {
                backgroundColor: option.selectedBg,
                borderColor: option.selectedBorder,
              },
            ]}
          >
            <View style={[styles.segmentDot, { backgroundColor: option.dotColor }]} />
            <Text
              numberOfLines={1}
              style={[
                styles.segmentLabel,
                {
                  color: isSelected
                    ? option.selectedText
                    : isDark
                      ? '#748094'
                      : colors.textSecondary,
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface ReceiptCardProps {
  amountLabel: string;
  currencyLabel: string;
  amountSlot: ReactNode;
  amountFooter?: ReactNode;
  children: ReactNode;
}

export function ReceiptCard({
  amountLabel,
  currencyLabel,
  amountSlot,
  amountFooter,
  children,
}: ReceiptCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const windowWidth = useWindowDimensions().width;
  const [cardWidth, setCardWidth] = useState(Math.max(0, windowWidth - CARD_MARGIN_HORIZONTAL * 2));

  const onLayout = (e: LayoutChangeEvent) => {
    const measured = e.nativeEvent.layout.width;
    if (measured > 0 && Math.abs(measured - cardWidth) > 0.5) {
      setCardWidth(measured);
    }
  };

  const gradientStart = isDark ? '#151E2A' : colors.surface;
  const gradientEnd = isDark ? '#111925' : colors.surface;
  const labelColor = isDark ? '#748094' : colors.textMuted;
  const currencyColor = isDark ? '#78859A' : colors.textSecondary;
  const perforationStroke = isDark ? 'rgba(255, 255, 255, 0.17)' : colors.borderStrong;

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.card,
        {
          boxShadow: isDark
            ? '0 18px 34px rgba(0, 0, 0, 0.5)'
            : '0 12px 28px rgba(15, 23, 42, 0.08)',
        },
      ]}
    >
      {/* Gradient body above the 11dp torn-paper teeth row */}
      <View style={styles.cardBodyBg} pointerEvents="none">
        <Svg style={StyleSheet.absoluteFill} accessible={false}>
          <Defs>
            <LinearGradient id="receiptCardBg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={gradientStart} />
              <Stop offset="1" stopColor={gradientEnd} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#receiptCardBg)" />
        </Svg>
      </View>

      {/* Torn-paper zigzag teeth along the bottom edge */}
      <View style={styles.teethRow} pointerEvents="none">
        <Svg width={cardWidth} height={TOOTH_HEIGHT} accessible={false}>
          <Path d={buildTeethPath(cardWidth)} fill={gradientEnd} />
        </Svg>
      </View>

      {/* Amount block */}
      <View style={styles.amountBlock}>
        <Text style={[styles.amountLabel, { color: labelColor }]}>{amountLabel}</Text>
        <View style={styles.amountLine}>
          {amountSlot}
          <Text style={[styles.currency, { color: currencyColor }]}>{currencyLabel}</Text>
        </View>
        {amountFooter}
      </View>

      {/* Perforation divider + edge cutouts */}
      <View style={styles.perforationWrap} pointerEvents="none">
        <View style={styles.perforationLine}>
          <Svg width="100%" height={1} accessible={false}>
            <Line
              x1="0"
              y1="0.5"
              x2="100%"
              y2="0.5"
              stroke={perforationStroke}
              strokeWidth={1}
              strokeDasharray="5 6"
            />
          </Svg>
        </View>
        <View
          style={[
            styles.perforationCircle,
            styles.perforationLeft,
            { backgroundColor: colors.background },
          ]}
        />
        <View
          style={[
            styles.perforationCircle,
            styles.perforationRight,
            { backgroundColor: colors.background },
          ]}
        />
      </View>

      {/* Receipt rows */}
      <View style={styles.rows}>{children}</View>
    </View>
  );
}

export interface ReceiptRowProps {
  label: string;
  value?: string | null;
  placeholder?: string;
  onPress?: () => void;
  showChevron?: boolean;
  isLast?: boolean;
  errorText?: string;
  children?: ReactNode;
}

export function ReceiptRow({
  label,
  value,
  placeholder,
  onPress,
  showChevron,
  isLast = false,
  errorText,
  children,
}: ReceiptRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { i18n } = useTranslation();

  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';
  const hasChevron = showChevron ?? Boolean(onPress);

  const labelColor = isDark ? '#748094' : colors.textMuted;
  const valueColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const placeholderColor = isDark ? '#5C6678' : colors.textMuted;
  const chevronColor = isDark ? '#4C5768' : colors.textMuted;
  const separatorColor = isDark ? 'rgba(255, 255, 255, 0.075)' : colors.divider;

  const content = (
    <View style={styles.rowInner}>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: labelColor }]}>{label}</Text>
        {children ?? (
          <Text
            numberOfLines={1}
            style={[
              value ? styles.rowValue : styles.rowPlaceholder,
              { color: value ? valueColor : placeholderColor },
            ]}
          >
            {value ?? placeholder}
          </Text>
        )}
        {errorText ? (
          <Text style={[styles.rowError, { color: colors.error }]}>{errorText}</Text>
        ) : null}
      </View>
      {hasChevron ? <Icon name={chevron} size={13} color={chevronColor} /> : null}
    </View>
  );

  return (
    <View>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${value ?? placeholder ?? ''}`}
          style={({ pressed }) => [pressed && styles.rowPressed]}
        >
          {content}
        </Pressable>
      ) : (
        content
      )}
      {!isLast ? (
        <View style={styles.rowSeparator} pointerEvents="none">
          <Svg width="100%" height={1} accessible={false}>
            <Line
              x1="0"
              y1="0.5"
              x2="100%"
              y2="0.5"
              stroke={separatorColor}
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
  },
  headerCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: t.fontFamily,
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 24,
    flexShrink: 1,
  },
  segmentTrack: {
    marginTop: 18,
    marginHorizontal: 18,
    height: 44,
    borderRadius: 14,
    padding: 4,
    gap: 4,
    flexDirection: 'row',
    borderWidth: 1,
  },
  segmentItem: {
    flex: 1,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  segmentLabel: {
    fontFamily: t.fontFamily,
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  card: {
    marginTop: CARD_MARGIN_TOP,
    marginHorizontal: CARD_MARGIN_HORIZONTAL,
    paddingBottom: 20,
    borderTopLeftRadius: CARD_RADIUS,
    borderTopRightRadius: CARD_RADIUS,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    overflow: 'visible',
  },
  cardBodyBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: TOOTH_HEIGHT,
    borderTopLeftRadius: CARD_RADIUS,
    borderTopRightRadius: CARD_RADIUS,
    overflow: 'hidden',
  },
  teethRow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: TOOTH_HEIGHT,
    overflow: 'hidden',
  },
  amountBlock: {
    paddingTop: 28,
    paddingHorizontal: 22,
    paddingBottom: 38,
  },
  amountLabel: {
    fontFamily: t.fontFamily,
    fontSize: 11.5,
    fontWeight: '700',
    lineHeight: 16,
    alignSelf: 'flex-start',
  },
  amountLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  perforationWrap: {
    position: 'relative',
    height: PERFORATION_CIRCLE,
    marginVertical: -PERFORATION_CIRCLE / 2,
    justifyContent: 'center',
  },
  perforationLine: {
    marginHorizontal: 22,
    height: 1,
  },
  perforationCircle: {
    position: 'absolute',
    top: 0,
    width: PERFORATION_CIRCLE,
    height: PERFORATION_CIRCLE,
    borderRadius: PERFORATION_CIRCLE / 2,
  },
  perforationLeft: {
    left: -PERFORATION_CIRCLE / 2,
  },
  perforationRight: {
    right: -PERFORATION_CIRCLE / 2,
  },
  rowInner: {
    paddingVertical: 14,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rows: {
    paddingTop: 14,
  },
  rowPressed: {
    opacity: 0.72,
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    fontFamily: t.fontFamily,
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 14,
  },
  rowValue: {
    fontFamily: t.fontFamily,
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 20,
    marginTop: 4,
  },
  rowPlaceholder: {
    fontFamily: t.fontFamily,
    fontSize: 14.5,
    fontWeight: '400',
    lineHeight: 20,
    marginTop: 4,
  },
  rowError: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 4,
  },
  rowSeparator: {
    marginHorizontal: 22,
    height: 1,
  },
}));
