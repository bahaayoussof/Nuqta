import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { Icon } from './Icon';
import { createStyles, useColors, useElevationScheme } from './tokens';

const TOOTH_WIDTH = 13;
const TOOTH_HEIGHT = 11;
const CARD_RADIUS = 22;
const CARD_MARGIN_TOP = 26;
const CARD_MARGIN_HORIZONTAL = 18;
const PERFORATION_CIRCLE = 20;
const NOTCH_RADIUS = PERFORATION_CIRCLE / 2;
const SHADOW_PAD = 6;

export function buildTeethPath(width: number): string {
  const count = Math.max(1, Math.ceil(width / TOOTH_WIDTH));
  let d = '';
  for (let i = 0; i < count; i += 1) {
    const x = i * TOOTH_WIDTH;
    d += `M${x} 0 L${x + TOOTH_WIDTH / 2} ${TOOTH_HEIGHT} L${x + TOOTH_WIDTH} 0 Z `;
  }
  return d.trim();
}

/**
 * Single closed receipt silhouette: rounded top corners, semicircular side notches centred on
 * `notchY` cut into the left/right edges, and a clean zigzag cut along the bottom edge.
 */
export function buildReceiptPath(width: number, height: number, notchY: number): string {
  if (width <= 0 || height <= TOOTH_HEIGHT) return '';
  const r = Math.min(CARD_RADIUS, width / 2, height / 2);
  const bottomY = height - TOOTH_HEIGHT;
  const nr = Math.min(NOTCH_RADIUS, Math.max(0, (bottomY - r) / 2));
  const clampedNotchY = Math.max(r + nr, Math.min(bottomY - nr, notchY));
  const count = Math.max(1, Math.floor(width / TOOTH_WIDTH));
  const tw = width / count;

  let d = `M 0 ${r} A ${r} ${r} 0 0 1 ${r} 0 L ${width - r} 0 A ${r} ${r} 0 0 1 ${width} ${r}`;
  if (nr > 0) {
    d += ` L ${width} ${clampedNotchY - nr} A ${nr} ${nr} 0 0 0 ${width} ${clampedNotchY + nr}`;
  }
  d += ` L ${width} ${bottomY}`;
  for (let i = count - 1; i >= 0; i -= 1) {
    const midX = (i + 0.5) * tw;
    const leftX = i * tw;
    d += ` L ${midX} ${height} L ${leftX} ${bottomY}`;
  }
  if (nr > 0) {
    d += ` L 0 ${clampedNotchY + nr} A ${nr} ${nr} 0 0 0 0 ${clampedNotchY - nr}`;
  }
  d += ' Z';
  return d;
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
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : colors.surfaceSubtle,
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

const AMOUNT_FONT_SIZE = 44;
const AMOUNT_MIN_FONT_SIZE = 22;
const AMOUNT_INPUT_HEIGHT = 62;
/** Caps the OS font scale so the largest valid amount still fits a narrow phone at the 22 floor. */
const AMOUNT_MAX_FONT_SCALE = 1.5;
/** Room the native input keeps for its caret. */
const CARET_ROOM = 8;

/** Font size that fits a text `naturalWidth` wide at 44 into `availableWidth`, from 44 down to 22. */
export function fitAmountFontSize(naturalWidth: number, availableWidth: number): number {
  if (naturalWidth <= 0 || availableWidth <= 0) return AMOUNT_FONT_SIZE;
  const fitted = Math.floor((AMOUNT_FONT_SIZE * availableWidth) / naturalWidth);
  return Math.max(AMOUNT_MIN_FONT_SIZE, Math.min(AMOUNT_FONT_SIZE, fitted));
}

/** Read-only amount of the receipt: one line, shrinks to fit. */
export function ReceiptAmount({ value, color }: { value: string; color: string }) {
  const styles = useStyles();
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={AMOUNT_MIN_FONT_SIZE / AMOUNT_FONT_SIZE}
      maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
      style={[styles.amount, { color }]}
    >
      {value}
    </Text>
  );
}

export interface ReceiptAmountInputProps {
  value: string;
  onChangeText: (text: string) => void;
  color: string;
  placeholderColor: string;
  accessibilityLabel: string;
}

/**
 * Editable amount of the receipt. `TextInput` has no `adjustsFontSizeToFit`, so a hidden copy of
 * the text at full size gives the width to fit.
 *
 * The grey `0` of an empty, unfocused amount is drawn here, not by the `placeholder` prop: with that prop
 * Android puts the caret of an empty centred input at the trailing edge. Focusing a filled amount
 * puts the caret after it, with nothing selected.
 */
export function ReceiptAmountInput({
  value,
  onChangeText,
  color,
  placeholderColor,
  accessibilityLabel,
}: ReceiptAmountInputProps) {
  const styles = useStyles();
  const [availableWidth, setAvailableWidth] = useState(0);
  const [naturalWidth, setNaturalWidth] = useState(0);
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const fontScale = Math.min(useWindowDimensions().fontScale, AMOUNT_MAX_FONT_SCALE);
  return (
    <View onLayout={(e) => setAvailableWidth(e.nativeEvent.layout.width - CARET_ROOM)}>
      <View
        style={styles.amountMeasure}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
          onLayout={(e) => setNaturalWidth(e.nativeEvent.layout.width)}
          style={styles.amount}
        >
          {value || '0'}
        </Text>
      </View>
      {value || focused ? null : (
        <View
          style={styles.amountPlaceholder}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text
            maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
            style={[styles.amount, styles.amountInput, { color: placeholderColor }]}
          >
            0
          </Text>
        </View>
      )}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => {
          setFocused(true);
          inputRef.current?.setSelection(value.length, value.length);
        }}
        onBlur={() => setFocused(false)}
        keyboardType="decimal-pad"
        accessibilityLabel={accessibilityLabel}
        maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
        style={[
          styles.amount,
          styles.amountInput,
          {
            color,
            fontSize: fitAmountFontSize(naturalWidth, availableWidth),
            height: AMOUNT_INPUT_HEIGHT * fontScale,
          },
        ]}
      />
    </View>
  );
}

export interface ReceiptCardProps {
  amountLabel: string;
  currencyLabel: string;
  currencyColor?: string;
  amountSlot: ReactNode;
  amountFooter?: ReactNode;
  children: ReactNode;
}

export function ReceiptCard({
  amountLabel,
  currencyLabel,
  currencyColor: currencyColorProp,
  amountSlot,
  amountFooter,
  children,
}: ReceiptCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const windowWidth = useWindowDimensions().width;
  const [cardSize, setCardSize] = useState({
    width: Math.max(0, windowWidth - CARD_MARGIN_HORIZONTAL * 2),
    height: 0,
  });
  const [notchY, setNotchY] = useState(140);

  const onCardLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (
      width > 0 &&
      height > 0 &&
      (Math.abs(width - cardSize.width) > 0.5 || Math.abs(height - cardSize.height) > 0.5)
    ) {
      setCardSize({ width, height });
    }
  };

  const onPerforationLayout = (e: LayoutChangeEvent) => {
    const center = e.nativeEvent.layout.y + e.nativeEvent.layout.height / 2;
    if (center > 0 && Math.abs(center - notchY) > 0.5) {
      setNotchY(center);
    }
  };

  const gradientStart = isDark ? '#151E2A' : colors.surface;
  const gradientEnd = isDark ? '#111925' : colors.surface;
  const labelColor = isDark ? '#748094' : colors.textMuted;
  const currencyColor = currencyColorProp ?? (isDark ? '#F4F7FB' : colors.textPrimary);
  const perforationStroke = isDark ? 'rgba(255, 255, 255, 0.17)' : colors.textMuted;
  const receiptPath = buildReceiptPath(cardSize.width, cardSize.height, notchY);

  return (
    <View style={styles.shadowWrapper}>
      <View onLayout={onCardLayout} style={styles.card}>
        {/* Unified receipt silhouette: soft true-shape shadow + rounded top, punched notches, zigzag cut */}
        {receiptPath ? (
          <View
            style={{
              position: 'absolute',
              top: -SHADOW_PAD,
              left: -SHADOW_PAD,
              width: cardSize.width + SHADOW_PAD * 2,
              height: cardSize.height + SHADOW_PAD * 2,
            }}
            pointerEvents="none"
          >
            <Svg
              width={cardSize.width + SHADOW_PAD * 2}
              height={cardSize.height + SHADOW_PAD * 2}
              accessible={false}
            >
              <Defs>
                <LinearGradient id="receiptCardBg" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={gradientStart} />
                  <Stop offset="1" stopColor={gradientEnd} />
                </LinearGradient>
              </Defs>
              <G transform={`translate(${SHADOW_PAD}, ${SHADOW_PAD})`}>
                <Path
                  d={receiptPath}
                  transform="translate(0, 3)"
                  fill={isDark ? 'rgba(0, 0, 0, 0.28)' : 'rgba(16, 24, 40, 0.06)'}
                />
                <Path d={receiptPath} fill="url(#receiptCardBg)" />
              </G>
            </Svg>
          </View>
        ) : null}

        {/* Amount block */}
        <View style={styles.amountBlock}>
          <Text style={[styles.amountLabel, { color: labelColor }]}>{amountLabel}</Text>
          <View style={styles.amountLine}>{amountSlot}</View>
          <Text style={[styles.currency, { color: currencyColor }]}>{currencyLabel}</Text>
          {amountFooter}
        </View>

        {/* Perforation divider (notches are punched directly into the receipt SVG path) */}
        <View onLayout={onPerforationLayout} style={styles.perforationWrap} pointerEvents="none">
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
        </View>

        {/* Receipt rows */}
        <View style={styles.rows}>{children}</View>
      </View>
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
  const separatorColor = isDark ? 'rgba(255, 255, 255, 0.075)' : colors.borderStrong;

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
  },
  segmentItem: {
    flex: 1,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
  shadowWrapper: {
    marginTop: CARD_MARGIN_TOP,
    marginHorizontal: CARD_MARGIN_HORIZONTAL,
  },
  card: {
    paddingBottom: 20 + TOOTH_HEIGHT,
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
    marginTop: 12,
  },
  amount: {
    fontFamily: t.fontFamily,
    fontSize: AMOUNT_FONT_SIZE,
    fontWeight: '700',
    lineHeight: 54,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  // Fixed height, no line height: Android drops the line height when JS sets the text, so the block
  // would jump.
  amountInput: {
    padding: 0,
    lineHeight: undefined,
    textAlignVertical: 'center',
  },
  amountPlaceholder: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
  },
  // Wider than any amount, so the hidden text is never squeezed by the card.
  amountMeasure: {
    position: 'absolute',
    width: 4000,
    flexDirection: 'row',
    opacity: 0,
  },
  // Trailing edge, opposite the label: right in English, left in Arabic.
  currency: {
    alignSelf: 'flex-end',
    marginTop: 4,
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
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
