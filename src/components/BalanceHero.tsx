import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, useWindowDimensions, type ViewInstance } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { formatAmount } from '@/lib/money';
import { createStyles, homeHero, useElevationScheme } from '@/theme/tokens';

import { FillSvg } from './FillSvg';
import { KhalisLettering } from './KhalisLettering';
import { Bone } from './Skeleton';

/*
 * The parts of the Home hero that a person's card shares with it (Zaki, Dec 24): the colour blobs,
 * ليك / عليك, and the settled خالص. Home's look is the default of each.
 */

/** Width the blob geometry was drawn at (owner's approved mockup, 2026-12-17). */
const DESIGN_WIDTH = 390;

/**
 * Width the settled خالص lettering is drawn at on that 390dp design (owner's mockup,
 * 2026-12-19: ink 253dp wide, 164dp tall). Capped so a wide screen does not stretch it.
 */
const LETTERING_WIDTH = 298;

/** The English settled word: 76dp serif italic on an 84dp line, as in the owner's mockup. */
const SETTLED_WORD = { fontSize: 76, height: 84, baseline: 70 } as const;

/**
 * Italic glyphs lean right past their advance box, so `textAnchor="middle"` centres the box, not
 * the ink, and the word looks pushed right. Until the drawn word is measured, it is shifted left by
 * this share of its font size: 10dp at 76dp, the shift the owner set by eye (2026-12-22).
 */
const ITALIC_OVERHANG_SHIFT = -10 / 76;

/** Measured ink shifts, by word, so the word sits centred from the first frame next time. */
const measuredShift = new Map<string, number>();

/** Frames to wait for the native text to be drawn before keeping the estimate. */
const MEASURE_TRIES = 10;

type BBoxElement = { getBBox?: () => { x?: number; width?: number } | undefined };

/**
 * The English settled word, drawn as SVG text: Android sized the italic Text by a measure narrower
 * than what it drew, and on some renders cut off the final "d" ("Settlea", owner's screenshots,
 * 2026-12-19). SVG measures and draws the word with the same paint. Its ink (the drawn glyphs, not
 * their advance box) is measured once drawn and the word moved so the ink sits in the middle of the
 * hero's width, on any screen width and with whichever serif the phone has (owner, 2026-12-22).
 */
function SettledWord({ label, color, scale }: { label: string; color: string; scale: number }) {
  const fontSize = SETTLED_WORD.fontSize * scale;
  const key = `${label}|${fontSize}`;
  const [shift, setShift] = useState(
    () => measuredShift.get(key) ?? ITALIC_OVERHANG_SHIFT * fontSize,
  );
  const [width, setWidth] = useState(0);
  const textRef = useRef<BBoxElement | null>(null);

  const measure = useCallback((): boolean => {
    let box: { x?: number; width?: number } | undefined;
    try {
      box = textRef.current?.getBBox?.();
    } catch {
      return false;
    }
    const x = box?.x;
    const inkWidth = box?.width;
    if (typeof x !== 'number' || typeof inkWidth !== 'number' || !(inkWidth > 0)) return false;
    // The box is in the SVG's own space, which the translate below does not move.
    const next = width / 2 - (x + inkWidth / 2);
    // A bad reading (an unfinished layout, a broken native call) keeps the estimate.
    if (!Number.isFinite(next) || Math.abs(next) > fontSize / 2) return true;
    measuredShift.set(key, next);
    setShift(next);
    return true;
  }, [fontSize, key, width]);

  useEffect(() => {
    if (width <= 0) return;
    let tries = 0;
    let frame: ReturnType<typeof requestAnimationFrame> | undefined;
    const tick = () => {
      tries += 1;
      if (measure() || tries >= MEASURE_TRIES) return;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [measure, width]);

  return (
    <Svg
      width="100%"
      height={SETTLED_WORD.height * scale}
      style={{ marginTop: 38 * scale, transform: [{ translateX: shift }] }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <SvgText
        ref={(node: unknown) => {
          textRef.current = node as BBoxElement | null;
        }}
        x="50%"
        y={SETTLED_WORD.baseline * scale}
        textAnchor="middle"
        fontFamily="serif"
        fontStyle="italic"
        fontSize={fontSize}
        fill={color}
      >
        {label}
      </SvgText>
    </Svg>
  );
}

type Blob = { color: string; opacity: number };

/**
 * Soft colour blobs behind a hero, fading into `base` at its bottom: the strong green one in the
 * top start corner, red low on the end side, a warm one between them. Settled swaps the colours for
 * greys and drops the red.
 */
export function HeroBlobs({
  base,
  settled,
  cutTop = 0,
}: {
  base: string;
  settled: boolean;
  /** How far below the top of the colours the hero starts: a card under a header shows less green. */
  cutTop?: number;
}) {
  const { i18n } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const tone = homeHero[useElevationScheme()];
  const isRtl = i18n.dir() === 'rtl';
  const main: Blob = settled ? tone.blob.settled : tone.blob.received;
  const soft: Blob = settled ? tone.blob.settledSoft : tone.blob.warm;

  const blobGradient = (id: string, blob: Blob, cx: number, cy: number, r: number) => (
    <RadialGradient id={id} cx={cx} cy={cy} r={r} gradientUnits="userSpaceOnUse">
      <Stop offset="0" stopColor={blob.color} stopOpacity={blob.opacity} />
      <Stop offset="1" stopColor={blob.color} stopOpacity={0} />
    </RadialGradient>
  );

  return (
    <FillSvg>
      {(size) => {
        const w = size?.width ?? windowWidth;
        const h = size?.height ?? 320;
        const k = w / DESIGN_WIDTH;
        const startX = (x: number) => (isRtl ? w - x * k : x * k);
        const fadeFrom = h * 0.62;
        return (
          <>
            <Defs>
              {blobGradient(
                'heroMain',
                main,
                startX(DESIGN_WIDTH * 0.05),
                -10 * k - cutTop,
                330 * k,
              )}
              {blobGradient('heroSoft', soft, startX(DESIGN_WIDTH * 0.55), h * 0.34, 160 * k)}
              {settled
                ? null
                : blobGradient(
                    'heroPaid',
                    tone.blob.paid,
                    startX(DESIGN_WIDTH + 20),
                    h * 0.62,
                    250 * k,
                  )}
              <LinearGradient
                id="heroFade"
                x1="0"
                y1={fadeFrom}
                x2="0"
                y2={h}
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0" stopColor={base} stopOpacity={0} />
                <Stop offset="1" stopColor={base} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width={w} height={h} fill="url(#heroMain)" />
            <Rect width={w} height={h} fill="url(#heroSoft)" />
            {settled ? null : <Rect width={w} height={h} fill="url(#heroPaid)" />}
            <Rect y={fadeFrom} width={w} height={h - fadeFrom} fill="url(#heroFade)" />
          </>
        );
      }}
    </FillSvg>
  );
}

/** ليك at the start edge, عليك below it at the end edge, each with its dot, label and amount. */
export function HeroSides({
  owedToMeMinor,
  iOweMinor,
  currency = 'EGP',
  onPressOwedToMe,
  onPressIOwe,
  loading,
}: {
  owedToMeMinor: bigint;
  iOweMinor: bigint;
  /** Read out after each amount. */
  currency?: string;
  onPressOwedToMe?: () => void;
  onPressIOwe?: () => void;
  /** The amounts are not read yet: the labels stay, a bone stands for each amount. */
  loading?: boolean;
}) {
  return (
    <View>
      <Side
        kind="received"
        minor={owedToMeMinor}
        currency={currency}
        onPress={onPressOwedToMe}
        loading={loading}
      />
      <Side
        kind="paid"
        minor={iOweMinor}
        currency={currency}
        onPress={onPressIOwe}
        loading={loading}
      />
    </View>
  );
}

function Side({
  kind,
  minor,
  currency,
  onPress,
  loading,
}: {
  kind: 'received' | 'paid';
  minor: bigint;
  currency: string;
  onPress?: () => void;
  loading?: boolean;
}) {
  const styles = useStyles();
  const { t, i18n } = useTranslation('home');
  const tone = homeHero[useElevationScheme()];
  const label = t(kind === 'received' ? 'hero.owedToMe' : 'hero.iOwe');
  const amount = formatAmount(minor, i18n.language === 'en' ? 'en' : 'ar');
  const side = [styles.side, kind === 'received' ? styles.sideStart : styles.sideEnd];
  const accessibilityLabel = `${label}, ${amount} ${currency}`;
  const labelRow = (
    <View style={styles.labelRow}>
      <View style={[styles.dot, { backgroundColor: homeHero.dot[kind] }]} />
      <Text style={[styles.label, { color: tone.text.secondary }]}>{label}</Text>
    </View>
  );
  if (loading) {
    return (
      <View style={side}>
        {labelRow}
        <View style={styles.amountBone}>
          <Bone width={kind === 'received' ? 158 : 130} height={36} line={44} radius={12} />
        </View>
      </View>
    );
  }
  const content = (
    <>
      {labelRow}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        style={[styles.amount, { color: minor > 0n ? tone.amount[kind] : tone.amount.zero }]}
      >
        {amount}
      </Text>
    </>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [side, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={accessibilityLabel} style={side}>
      {content}
    </View>
  );
}

/**
 * Settled (owner, 2026-12-19): the word itself, big and faint, then one line under it. Arabic uses
 * his own خالص calligraphy; English has no Thuluth, so a serif italic.
 */
export function HeroSettled({
  subtitle,
  scale = 1,
  ref,
}: {
  subtitle: string;
  /** 1 is the word's full size. */
  scale?: number;
  ref?: Ref<ViewInstance>;
}) {
  const styles = useStyles();
  const { t, i18n } = useTranslation('home');
  const { width } = useWindowDimensions();
  const { settled } = homeHero[useElevationScheme()];
  const english = i18n.language === 'en';
  const letteringWidth = Math.min(
    LETTERING_WIDTH,
    Math.round(width * (LETTERING_WIDTH / DESIGN_WIDTH)),
  );
  return (
    // The lettering starts right under the header (its own viewBox carries the top margin).
    <View
      ref={ref}
      collapsable={false}
      style={[styles.settledBlock, { marginTop: -12 * scale, marginBottom: 12 * scale }]}
    >
      {english ? (
        // It sits lower than the Arabic drawing.
        <SettledWord label={t('hero.settled')} color={settled.lettering} scale={scale} />
      ) : (
        <KhalisLettering
          width={letteringWidth * scale}
          color={settled.lettering}
          accessibilityLabel={t('hero.settled')}
        />
      )}
      <Text
        style={[
          styles.settledSubtitle,
          { color: settled.subtitle, marginTop: (english ? 25 : 16) * scale },
        ]}
      >
        {subtitle}
      </Text>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  side: {
    maxWidth: '100%',
  },
  sideStart: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  sideEnd: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
    marginTop: 12,
  },
  pressed: {
    opacity: 0.75,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: 14,
  },
  amount: {
    marginTop: 10,
    maxWidth: '100%',
    direction: 'ltr',
    fontFamily: t.fontFamily,
    fontSize: 38,
    fontWeight: '700',
    lineHeight: 44,
    includeFontPadding: false,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  amountBone: {
    marginTop: 10,
  },
  settledBlock: {
    alignItems: 'center',
  },
  settledSubtitle: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    textAlign: 'center',
  },
}));
