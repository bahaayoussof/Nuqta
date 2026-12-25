import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Keyboard,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { useErrorInView } from './errorInView';
import { Icon } from './Icon';
import { useCentredLabel } from './opticalCentring';
import { textDirection } from '@/lib/bidi';
import { amountEdit } from '@/lib/money';
import {
  createStyles,
  SheetScope,
  spacing,
  useColors,
  useElevationScheme,
  useHeaderDivider,
} from '@/theme/tokens';

const TOOTH_WIDTH = 13;
const TOOTH_HEIGHT = 11;
const CARD_RADIUS = 22;
const CARD_MARGIN_TOP = 26;
const CARD_MARGIN_HORIZONTAL = 18;
const PERFORATION_CIRCLE = 20;
const NOTCH_RADIUS = PERFORATION_CIRCLE / 2;
const SHADOW_PAD = 6;
const SEGMENT_FONT_SIZE = 13.5;
const TAB_FONT_SIZE = 13;

/**
 * Single closed receipt silhouette: rounded top corners, semicircular side notches centred on
 * `notchY` cut into the left/right edges, and a clean zigzag cut along the bottom edge.
 */
function buildReceiptPath(width: number, height: number, notchY: number): string {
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

/**
 * Upper receipt silhouette from the rounded top corners down to just above the perforation
 * notches and dashed divider.
 */
function buildAmountBlockPath(width: number, notchY: number): string {
  if (width <= 0 || notchY <= 0) return '';
  const r = Math.min(CARD_RADIUS, width / 2, notchY);
  const bottomY = Math.max(r, notchY - NOTCH_RADIUS);
  return (
    `M 0 ${r} A ${r} ${r} 0 0 1 ${r} 0 L ${width - r} 0 A ${r} ${r} 0 0 1 ${width} ${r}` +
    ` L ${width} ${bottomY} L 0 ${bottomY} Z`
  );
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
  const headerDividerStyle = useHeaderDivider();
  const isDark = useElevationScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';

  const iconName = variant === 'close' ? 'close' : rtl ? 'arrowRight' : 'arrowLeft';
  const titleColor = isDark ? '#F4F7FB' : colors.textPrimary;

  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: insets.top + 16,
          paddingBottom: spacing.space3,
          backgroundColor: colors.background,
        },
        headerDividerStyle,
      ]}
    >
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
      <Text
        style={[styles.headerTitle, { color: titleColor }]}
        numberOfLines={1}
        accessibilityRole="header"
      >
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
  const centred = useCentredLabel(SEGMENT_FONT_SIZE);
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
                centred,
                {
                  color: isSelected
                    ? option.selectedText
                    : isDark
                      ? colors.textMuted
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
const AMOUNT_LINE_HEIGHT = 54;
const AMOUNT_INPUT_HEIGHT = 62;
/** Caps the OS font scale so the largest valid amount still fits a narrow phone at the 22 floor. */
const AMOUNT_MAX_FONT_SCALE = 1.5;
/** Room the native input keeps for its caret. */
const CARET_ROOM = 8;
const CURRENCY_FONT_SIZE = 14;
/** Gap between the number and its currency. */
const CURRENCY_GAP = 8;

/** The currency the card's amount shows at the trailing edge; set by `ReceiptCard`. */
const ReceiptCurrencyContext = createContext<{ label: string; color: string } | null>(null);

/** Font size that fits a text `naturalWidth` wide at 44 into `availableWidth`, from 44 down to 22. */
export function fitAmountFontSize(naturalWidth: number, availableWidth: number): number {
  if (naturalWidth <= 0 || availableWidth <= 0) return AMOUNT_FONT_SIZE;
  const fitted = Math.floor((AMOUNT_FONT_SIZE * availableWidth) / naturalWidth);
  return Math.max(AMOUNT_MIN_FONT_SIZE, Math.min(AMOUNT_FONT_SIZE, fitted));
}

/**
 * The fitted size of an amount and the room kept for its currency. A hidden copy of the text at
 * full size gives its width; the currency's own width is kept free on both sides, so the number
 * stays centred without colliding with the currency at the trailing edge.
 */
function useAmountFit(text: string) {
  const currency = useContext(ReceiptCurrencyContext);
  const [boxWidth, setBoxWidth] = useState(0);
  const [naturalWidth, setNaturalWidth] = useState(0);
  const [currencyWidth, setCurrencyWidth] = useState(0);
  const fontScale = Math.min(useWindowDimensions().fontScale, AMOUNT_MAX_FONT_SCALE);
  const reserved = currency ? 2 * (currencyWidth + CURRENCY_GAP) : 0;
  return {
    currency,
    fontScale,
    onBoxLayout: (e: LayoutChangeEvent) => setBoxWidth(e.nativeEvent.layout.width),
    fontSize: (extraRoom: number) =>
      fitAmountFontSize(naturalWidth, boxWidth - extraRoom - reserved),
    measure: (
      <AmountMeasure
        text={text}
        currency={currency?.label ?? null}
        onText={setNaturalWidth}
        onCurrency={setCurrencyWidth}
      />
    ),
  };
}

function AmountMeasure({
  text,
  currency,
  onText,
  onCurrency,
}: {
  text: string;
  currency: string | null;
  onText: (width: number) => void;
  onCurrency: (width: number) => void;
}) {
  const styles = useStyles();
  return (
    <View
      style={styles.amountMeasure}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
        onLayout={(e) => onText(e.nativeEvent.layout.width)}
        style={styles.amount}
      >
        {text}
      </Text>
      {currency ? (
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
          onLayout={(e) => onCurrency(e.nativeEvent.layout.width)}
          style={styles.currency}
        >
          {currency}
        </Text>
      ) : null}
    </View>
  );
}

/** The card's currency at the trailing edge of the amount block, vertically centred on the number. */
function AmountCurrency({
  label,
  color,
  hidden,
}: {
  label: string;
  color: string;
  hidden?: boolean;
}) {
  const styles = useStyles();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={styles.currencyBox}
    >
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
        style={[styles.currency, { color }]}
      >
        {label}
      </Text>
    </View>
  );
}

/** Read-only amount of the receipt: one line, shrinks to fit, the currency at the trailing edge. */
export function ReceiptAmount({ value, color }: { value: string; color: string }) {
  const styles = useStyles();
  const fit = useAmountFit(value);
  const fontSize = fit.fontSize(0);
  return (
    <View onLayout={fit.onBoxLayout}>
      {fit.measure}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={AMOUNT_MAX_FONT_SCALE}
        style={[styles.amount, { color, fontSize }]}
      >
        {value}
      </Text>
      {fit.currency ? (
        <AmountCurrency label={fit.currency.label} color={fit.currency.color} />
      ) : null}
    </View>
  );
}

export interface ReceiptAmountInputProps {
  value: string;
  /** Told the amount as the field shows it: grouped, with no zeros in front (`amountEdit`). */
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
 *
 * The field runs left to right in Arabic too. In a right-to-left line the start of a number is at
 * its right edge: the caret after "300,250" was drawn at its left, and a tap on its right put the
 * next digit in front (`3,300,250`, phone report Dec 25).
 *
 * When the field shows something else than what was typed, Android guesses where the caret goes, so
 * it is put back at the edit by hand. Not by a `selection` prop, which would fight every tap.
 */
export function ReceiptAmountInput({
  value,
  onChangeText,
  color,
  placeholderColor,
  accessibilityLabel,
}: ReceiptAmountInputProps) {
  const styles = useStyles();
  const fit = useAmountFit(value || '0');
  const inputRef = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  const caretBefore = useRef(value.length);
  const [caret, setCaret] = useState<{ at: number } | null>(null);
  // After `TextInput`'s own layout effect, which writes the new text.
  useLayoutEffect(() => {
    if (caret) inputRef.current?.setSelection(caret.at, caret.at);
  }, [caret]);
  const edit = (typed: string) => {
    const next = amountEdit(value, typed, caretBefore.current);
    caretBefore.current = next.caret;
    onChangeText(next.text);
    if (next.text !== typed) setCaret({ at: next.caret });
  };
  const fontSize = fit.fontSize(CARET_ROOM);
  // Android's Back closes the keyboard but leaves the field focused, so the next tap is no new
  // focus and the caret stays wherever it landed. Leaving the field makes that tap a fresh start.
  useEffect(() => {
    if (!focused) return;
    const hidden = Keyboard.addListener('keyboardDidHide', () => inputRef.current?.blur());
    return () => hidden.remove();
  }, [focused]);
  return (
    <View onLayout={fit.onBoxLayout}>
      {fit.measure}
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
        onChangeText={edit}
        onSelectionChange={(e) => {
          caretBefore.current = e.nativeEvent.selection.end;
        }}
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
            fontSize,
            height: AMOUNT_INPUT_HEIGHT * fit.fontScale,
          },
        ]}
      />
      {fit.currency ? (
        <AmountCurrency label={fit.currency.label} color={fit.currency.color} hidden />
      ) : null}
    </View>
  );
}

export interface ReceiptDirectionTabProps {
  value: 'RECEIVED' | 'PAID';
  onChange: (value: 'RECEIVED' | 'PAID') => void;
  receivedLabel: string;
  paidLabel: string;
  accessibilityLabel?: string;
}

/** The colour of a direction: red for paid, green for received. */
export function useDirectionColor(direction: 'RECEIVED' | 'PAID'): string {
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  if (direction === 'RECEIVED') return isDark ? '#35D07F' : colors.received;
  return isDark ? '#F26D6D' : colors.paid;
}

/** `#RRGGBB` at `alpha`. */
function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const TAB_HEIGHT = 44;
const TAB_RADIUS = 12;
const TAB_BORDER_WIDTH = 1;
/** Selected segment corner, inset by the dashed border so both curves stay concentric. */
const TAB_INNER_RADIUS = TAB_RADIUS - TAB_BORDER_WIDTH;

/**
 * Paid / received tab inside the amount block. Its dashed outline has no bottom: it sits on the
 * receipt's perforation, which reads as its baseline. Paid comes first (the right side in Arabic).
 */
export function ReceiptDirectionTab({
  value,
  onChange,
  receivedLabel,
  paidLabel,
  accessibilityLabel,
}: ReceiptDirectionTabProps) {
  const styles = useStyles();
  const colors = useColors();
  const centred = useCentredLabel(TAB_FONT_SIZE);
  const isDark = useElevationScheme() === 'dark';
  const [width, setWidth] = useState(0);
  const paidColor = useDirectionColor('PAID');
  const receivedColor = useDirectionColor('RECEIVED');
  const mutedColor = colors.textMuted;
  const r = TAB_RADIUS;
  const outline =
    width > 2 * r
      ? `M 0.5 ${TAB_HEIGHT} L 0.5 ${r + 0.5} A ${r} ${r} 0 0 1 ${r + 0.5} 0.5` +
        ` L ${width - r - 0.5} 0.5 A ${r} ${r} 0 0 1 ${width - 0.5} ${r + 0.5}` +
        ` L ${width - 0.5} ${TAB_HEIGHT}`
      : '';

  const options = [
    { key: 'PAID' as const, label: paidLabel, color: paidColor },
    { key: 'RECEIVED' as const, label: receivedLabel, color: receivedColor },
  ];

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.tab}
    >
      {outline ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width={width} height={TAB_HEIGHT} accessible={false}>
            <Path
              d={outline}
              fill="none"
              stroke={perforationColor(isDark, colors.textMuted)}
              strokeWidth={TAB_BORDER_WIDTH}
              strokeDasharray="5 6"
            />
          </Svg>
        </View>
      ) : null}
      {options.map((option, index) => {
        const isSelected = value === option.key;
        const tint = isSelected ? option.color : mutedColor;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            style={[
              styles.tabItem,
              index === 0 ? styles.tabItemFirst : styles.tabItemLast,
              isSelected && {
                backgroundColor: withAlpha(option.color, 0.12),
              },
            ]}
          >
            <View style={[styles.segmentDot, { backgroundColor: tint }]} />
            <Text numberOfLines={1} style={[styles.tabLabel, centred, { color: tint }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function perforationColor(isDark: boolean, muted: string): string {
  return isDark ? 'rgba(255, 255, 255, 0.17)' : muted;
}

/** Faint wash of `color` over the receipt or its amount block, fading downward. */
function ReceiptTint({
  id,
  path,
  color,
  strength,
  endOpacity,
  opacity,
  size,
}: {
  id: string;
  path: string;
  color: string;
  strength: number;
  endOpacity: number;
  opacity: Animated.AnimatedInterpolation<number> | Animated.Value;
  size: { width: number; height: number };
}) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      <Svg width={size.width} height={size.height} accessible={false}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={strength} />
            <Stop offset="1" stopColor={color} stopOpacity={endOpacity} />
          </LinearGradient>
        </Defs>
        <G transform={`translate(${SHADOW_PAD}, ${SHADOW_PAD})`}>
          <Path d={path} fill={`url(#${id})`} />
        </G>
      </Svg>
    </Animated.View>
  );
}

export interface ReceiptCardProps {
  amountLabel: string;
  /** Shown at the trailing edge of the amount block, vertically centred on the number. */
  currencyLabel: string;
  amountSlot: ReactNode;
  /** Under the amount, in its form. */
  amountError?: string;
  /** Tab under the amount, sitting on the perforation (see `ReceiptDirectionTab`). */
  directionTab?: ReactNode;
  /** Washes the card red (paid) or green (received), cross-fading on change. */
  tone?: 'received' | 'paid';
  /** Where `tone` applies: the full `'card'` (default) or `'amountBlock'` (fading to 0 above the divider). */
  toneScope?: 'card' | 'amountBlock';
  children: ReactNode;
}

const TONE_FADE_MS = 150;

/**
 * The amount with its error and tab. A component of its own, before the rows: a save that finds
 * both an amount and a person missing shows the amount (`errorInView` takes the first to ask).
 */
function AmountBlock({
  errorText,
  withTab,
  children,
}: {
  errorText?: string;
  withTab: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  const field = useErrorInView(errorText);
  return (
    <View ref={field} style={[styles.amountBlock, withTab ? styles.amountBlockWithTab : null]}>
      {children}
    </View>
  );
}

export function ReceiptCard({
  amountLabel,
  currencyLabel,
  amountSlot,
  amountError,
  directionTab,
  tone,
  toneScope = 'card',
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
  const [paidShown] = useState(() => new Animated.Value(tone === 'paid' ? 1 : 0));
  useEffect(() => {
    Animated.timing(paidShown, {
      toValue: tone === 'paid' ? 1 : 0,
      duration: TONE_FADE_MS,
      useNativeDriver: true,
    }).start();
  }, [tone, paidShown]);
  const paidTint = useDirectionColor('PAID');
  const receivedTint = useDirectionColor('RECEIVED');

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

  // On a sheet the page's dark receipt is too close to the sheet's own colour: the sheet's card one.
  const inSheet = useContext(SheetScope);
  const gradientStart = isDark && !inSheet ? '#151E2A' : colors.surface;
  const gradientEnd = isDark && !inSheet ? '#111925' : colors.surface;
  const labelColor = colors.textMuted;
  const currencyColor = colors.textMuted;
  const perforationStroke = perforationColor(isDark, colors.textMuted);
  const tintStrength = isDark ? 0.1 : 0.07;
  const shadowedSize = {
    width: cardSize.width + SHADOW_PAD * 2,
    height: cardSize.height + SHADOW_PAD * 2,
  };
  const receiptPath = buildReceiptPath(cardSize.width, cardSize.height, notchY);
  const tintPath =
    toneScope === 'amountBlock' ? buildAmountBlockPath(cardSize.width, notchY) : receiptPath;
  const tintEndOpacity = toneScope === 'amountBlock' ? 0 : tintStrength / 5;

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
            {tone && tintPath ? (
              <>
                <ReceiptTint
                  id="receiptTintReceived"
                  path={tintPath}
                  color={receivedTint}
                  strength={tintStrength}
                  endOpacity={tintEndOpacity}
                  opacity={paidShown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })}
                  size={shadowedSize}
                />
                <ReceiptTint
                  id="receiptTintPaid"
                  path={tintPath}
                  color={paidTint}
                  strength={tintStrength}
                  endOpacity={tintEndOpacity}
                  opacity={paidShown}
                  size={shadowedSize}
                />
              </>
            ) : null}
          </View>
        ) : null}

        {/* Amount block */}
        <AmountBlock errorText={amountError} withTab={Boolean(directionTab)}>
          <Text style={[styles.amountLabel, { color: labelColor }]}>{amountLabel}</Text>
          <ReceiptCurrencyContext.Provider value={{ label: currencyLabel, color: currencyColor }}>
            <View style={styles.amountLine}>{amountSlot}</View>
          </ReceiptCurrencyContext.Provider>
          {amountError ? (
            <Text accessibilityRole="alert" style={[styles.amountError, { color: colors.error }]}>
              {amountError}
            </Text>
          ) : null}
          {directionTab ? <View style={styles.tabWrap}>{directionTab}</View> : null}
        </AmountBlock>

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
  /** The user's own words (a note): in full, not its first line, and on its own language's side. */
  wholeText?: boolean;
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
  wholeText = false,
  children,
}: ReceiptRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { i18n } = useTranslation();

  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';
  const hasChevron = showChevron ?? Boolean(onPress);
  const field = useErrorInView(errorText);

  const labelColor = colors.textMuted;
  const valueColor = isDark ? '#F4F7FB' : colors.textPrimary;
  const placeholderColor = colors.textMuted;
  const chevronColor = isDark ? '#4C5768' : colors.textMuted;
  const separatorColor = isDark ? 'rgba(255, 255, 255, 0.075)' : colors.borderStrong;

  const content = (
    <View style={styles.rowInner}>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: labelColor }]}>{label}</Text>
        {children ?? (
          <Text
            numberOfLines={wholeText ? undefined : 1}
            style={[
              value ? styles.rowValue : styles.rowPlaceholder,
              { color: value ? valueColor : placeholderColor },
              wholeText && value ? { direction: textDirection(value, i18n.dir()) } : null,
            ]}
          >
            {value ?? placeholder}
          </Text>
        )}
        {errorText ? (
          <Text accessibilityLiveRegion="polite" style={[styles.rowError, { color: colors.error }]}>
            {errorText}
          </Text>
        ) : null}
      </View>
      {hasChevron ? <Icon name={chevron} size={13} color={chevronColor} /> : null}
    </View>
  );

  return (
    <View ref={field}>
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
    fontWeight: '500',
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
    fontSize: SEGMENT_FONT_SIZE,
    fontWeight: '500',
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
  // The tab's bottom edge is the block's bottom, where the perforation line runs.
  amountBlockWithTab: {
    paddingBottom: 0,
  },
  tabWrap: {
    marginTop: 22,
  },
  tab: {
    height: TAB_HEIGHT,
    flexDirection: 'row',
    padding: TAB_BORDER_WIDTH,
    borderTopStartRadius: TAB_RADIUS,
    borderTopEndRadius: TAB_RADIUS,
    overflow: 'hidden',
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tabItemFirst: {
    borderTopStartRadius: TAB_INNER_RADIUS,
  },
  tabItemLast: {
    borderTopEndRadius: TAB_INNER_RADIUS,
  },
  tabLabel: {
    fontFamily: t.fontFamily,
    fontSize: TAB_FONT_SIZE,
    fontWeight: '700',
    lineHeight: 18,
  },
  amountLabel: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    fontWeight: '500',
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
    lineHeight: AMOUNT_LINE_HEIGHT,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  amountError: {
    marginTop: 8,
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  // Fixed height, no line height: Android drops the line height when JS sets the text, so the block
  // would jump.
  amountInput: {
    padding: 0,
    lineHeight: undefined,
    textAlignVertical: 'center',
    direction: 'ltr',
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
  currency: {
    fontFamily: t.fontFamily,
    fontSize: CURRENCY_FONT_SIZE,
    fontWeight: '500',
  },
  // At the trailing edge of the amount block (left in Arabic, right in English), vertically centred on the number.
  currencyBox: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    end: 0,
    justifyContent: 'center',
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
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  rowValue: {
    fontFamily: t.fontFamily,
    fontSize: 14.5,
    fontWeight: '500',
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
