import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { formatAmount } from '@/lib/money';

import { Icon } from '@/components/Icon';
import { KhalisLettering } from './KhalisLettering';
import { createStyles, homeHero, useColors, useElevationScheme } from '@/theme/tokens';

export interface HomeHeroCardProps {
  greeting: string;
  /** The name inside `greeting`, drawn darker and heavier than the words before it. */
  name?: string;
  /** The linked Google account's photo URL; without one (or when it fails) the person icon. */
  photo?: string | null;
  /** Sync needs attention: an amber dot over the avatar. */
  alert?: boolean;
  owedToMe: bigint | number;
  iOwe: bigint | number;
  onPressOwedToMe?: () => void;
  onPressIOwe?: () => void;
  onPressProfile?: () => void;
  /** Coach-mark target: the ليك / عليك block (or the settled word). */
  summaryRef?: Ref<ViewInstance>;
}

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
function SettledWord({ label, color }: { label: string; color: string }) {
  const styles = useStyles();
  const key = `${label}|${SETTLED_WORD.fontSize}`;
  const [shift, setShift] = useState(
    () => measuredShift.get(key) ?? ITALIC_OVERHANG_SHIFT * SETTLED_WORD.fontSize,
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
    if (!Number.isFinite(next) || Math.abs(next) > SETTLED_WORD.fontSize / 2) return true;
    measuredShift.set(key, next);
    setShift(next);
    return true;
  }, [key, width]);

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
      height={SETTLED_WORD.height}
      style={[styles.settledWord, { transform: [{ translateX: shift }] }]}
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
        y={SETTLED_WORD.baseline}
        textAnchor="middle"
        fontFamily="serif"
        fontStyle="italic"
        fontSize={SETTLED_WORD.fontSize}
        fill={color}
      >
        {label}
      </SvgText>
    </Svg>
  );
}

type Blob = { color: string; opacity: number };

/**
 * Home hero (owner, 2026-12-17/18): greeting and avatar on one row, "ملخص حسابك", then what
 * people owe you (ليك) at the start edge and what you owe (عليك) below it at the end edge, over
 * soft colour blobs that fade into the page. No net balance and no card. When both are zero it
 * shows only "خالص" over grey.
 */
export function HomeHeroCard({
  greeting,
  name,
  photo,
  alert,
  owedToMe,
  iOwe,
  onPressOwedToMe,
  onPressIOwe,
  onPressProfile,
  summaryRef,
}: HomeHeroCardProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation('home');
  const { width: windowWidth } = useWindowDimensions();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const tone = isDark ? homeHero.dark : homeHero.light;
  const nameAt = name ? greeting.lastIndexOf(name) : -1;
  const language = i18n.language === 'en' ? 'en' : 'ar';
  const isRtl = i18n.dir() === 'rtl';
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  // A photo that failed to load shows the icon instead of a broken frame (a new URL tries again).
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const showPhoto = !!photo && photo !== failedPhoto;

  const owedToMeMinor = BigInt(owedToMe);
  const iOweMinor = BigInt(iOwe);
  const settled = owedToMeMinor === 0n && iOweMinor === 0n;
  const owedToMeAmount = formatAmount(owedToMeMinor, language);
  const iOweAmount = formatAmount(iOweMinor, language);

  // Blobs: the strong one in the top start corner, a second low on the end side, a warm one
  // between them. Settled swaps the colours for greys and drops the second blob.
  const w = size?.width ?? windowWidth;
  const h = size?.height ?? 320;
  const k = w / DESIGN_WIDTH;
  const startX = (x: number) => (isRtl ? w - x * k : x * k);
  const letteringWidth = Math.min(
    LETTERING_WIDTH,
    Math.round(w * (LETTERING_WIDTH / DESIGN_WIDTH)),
  );
  const main: Blob = settled ? tone.blob.settled : tone.blob.received;
  const soft: Blob = settled ? tone.blob.settledSoft : tone.blob.warm;
  const fadeFrom = h * 0.62;

  const blobGradient = (id: string, blob: Blob, cx: number, cy: number, r: number) => (
    <RadialGradient id={id} cx={cx} cy={cy} r={r} gradientUnits="userSpaceOnUse">
      <Stop offset="0" stopColor={blob.color} stopOpacity={blob.opacity} />
      <Stop offset="1" stopColor={blob.color} stopOpacity={0} />
    </RadialGradient>
  );

  return (
    <View
      onLayout={(e) => {
        const { width: lw, height: lh } = e.nativeEvent.layout;
        setSize((prev) =>
          prev && prev.width === lw && prev.height === lh ? prev : { width: lw, height: lh },
        );
      }}
      style={[styles.hero, { backgroundColor: colors.background }]}
    >
      <Svg style={StyleSheet.absoluteFill} width={w} height={h} accessible={false}>
        <Defs>
          {blobGradient('homeHeroMain', main, startX(DESIGN_WIDTH * 0.05), -10 * k, 330 * k)}
          {blobGradient('homeHeroSoft', soft, startX(DESIGN_WIDTH * 0.55), h * 0.34, 160 * k)}
          {settled
            ? null
            : blobGradient(
                'homeHeroPaid',
                tone.blob.paid,
                startX(DESIGN_WIDTH + 20),
                h * 0.62,
                250 * k,
              )}
          <LinearGradient
            id="homeHeroFade"
            x1="0"
            y1={fadeFrom}
            x2="0"
            y2={h}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={w} height={h} fill="url(#homeHeroMain)" />
        <Rect width={w} height={h} fill="url(#homeHeroSoft)" />
        {settled ? null : <Rect width={w} height={h} fill="url(#homeHeroPaid)" />}
        <Rect y={fadeFrom} width={w} height={h - fadeFrom} fill="url(#homeHeroFade)" />
      </Svg>

      <View style={[styles.content, { paddingTop: insets.top + 18 }]}>
        {/* Greeting at the start edge, avatar at the end edge, on one row (owner, Dec 18). */}
        <View style={styles.headerRow}>
          {/* One line: a long name shrinks a little, then ends with an ellipsis. */}
          <Text
            style={[styles.greeting, { color: tone.greeting.lead }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {nameAt >= 0
              ? [
                  greeting.slice(0, nameAt),
                  <Text key="name" style={[styles.greetingName, { color: tone.greeting.name }]}>
                    {greeting.slice(nameAt)}
                  </Text>,
                ]
              : greeting}
          </Text>
          <Pressable
            onPress={onPressProfile}
            disabled={!onPressProfile}
            accessibilityRole="button"
            accessibilityLabel={t('hero.profile')}
            style={({ pressed }) => [
              styles.profile,
              {
                backgroundColor: tone.profile.background,
                borderColor: tone.profile.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            {/* The icon stays under the photo, so the circle is never blank while it loads. */}
            <Icon name="user" size={24} color={tone.profile.icon} />
            {showPhoto ? (
              <Image
                source={{ uri: photo }}
                resizeMode="cover"
                onError={() => setFailedPhoto(photo)}
                style={styles.photo}
                accessible={false}
              />
            ) : null}
            {alert ? (
              <View
                testID="home-avatar-alert"
                style={[
                  styles.alert,
                  { backgroundColor: colors.warning, borderColor: colors.background },
                ]}
              />
            ) : null}
          </Pressable>
        </View>
        {settled ? null : (
          <Text style={[styles.subtitle, { color: tone.text.secondary }]}>
            {t('hero.subtitle')}
          </Text>
        )}

        {settled ? (
          // Settled (owner, 2026-12-19): the word itself, big and faint, then one line under it.
          // Arabic uses his own خالص calligraphy; English has no Thuluth, so a serif italic.
          <View ref={summaryRef} collapsable={false} style={styles.settledBlock}>
            {language === 'ar' ? (
              <KhalisLettering
                width={letteringWidth}
                color={tone.settled.lettering}
                accessibilityLabel={t('hero.settled')}
              />
            ) : (
              <SettledWord label={t('hero.settled')} color={tone.settled.lettering} />
            )}
            <Text
              style={[
                styles.settledSubtitle,
                language === 'en' && styles.settledSubtitleEn,
                { color: tone.settled.subtitle },
              ]}
            >
              {t('hero.settledSubtitle')}
            </Text>
          </View>
        ) : (
          <View ref={summaryRef} collapsable={false} style={styles.summary}>
            <Pressable
              onPress={onPressOwedToMe}
              disabled={!onPressOwedToMe}
              accessibilityRole="button"
              accessibilityLabel={`${t('hero.owedToMe')}, ${owedToMeAmount} EGP`}
              style={({ pressed }) => [styles.side, styles.sideStart, pressed && styles.pressed]}
            >
              <View style={styles.labelRow}>
                <View style={[styles.dot, { backgroundColor: homeHero.dot.received }]} />
                <Text style={[styles.label, { color: tone.text.secondary }]}>
                  {t('hero.owedToMe')}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={[
                  styles.amount,
                  {
                    color: owedToMeMinor > 0n ? tone.amount.received : tone.amount.zero,
                  },
                ]}
              >
                {owedToMeAmount}
              </Text>
            </Pressable>

            <Pressable
              onPress={onPressIOwe}
              disabled={!onPressIOwe}
              accessibilityRole="button"
              accessibilityLabel={`${t('hero.iOwe')}, ${iOweAmount} EGP`}
              style={({ pressed }) => [
                styles.side,
                styles.sideEnd,
                styles.secondSide,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.labelRow}>
                <View style={[styles.dot, { backgroundColor: homeHero.dot.paid }]} />
                <Text style={[styles.label, { color: tone.text.secondary }]}>{t('hero.iOwe')}</Text>
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                style={[
                  styles.amount,
                  { color: iOweMinor > 0n ? tone.amount.paid : tone.amount.zero },
                ]}
              >
                {iOweAmount}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  hero: {
    width: '100%',
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // flex 1, not sized to its own text: Android measures Tajawal a few px short, which broke the
  // name onto a second line (as in CoachMark). Natural alignment keeps it on the start edge.
  greeting: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  greetingName: {
    fontWeight: '800',
  },
  subtitle: {
    alignSelf: 'flex-start',
    marginTop: 4,
    fontFamily: t.fontFamily,
    fontSize: 14,
  },
  // 52px circle: white ring + hairline border, the photo (or icon) inside.
  profile: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // Over the icon, inside the ring's 2dp gap.
  photo: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    start: 2,
    end: 2,
    borderRadius: 26,
  },
  // Amber dot on the top end corner, ringed in the hero background so it reads over a photo.
  alert: {
    position: 'absolute',
    top: -2,
    end: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2.5,
  },
  summary: {
    marginTop: 12,
  },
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
  },
  secondSide: {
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
  // The lettering starts right under the header (its own viewBox carries the top margin), and the
  // line under it is centred with it.
  settledBlock: {
    marginTop: -12,
    marginBottom: 12,
    alignItems: 'center',
  },
  // English has no Thuluth to draw with, so the word itself is the lettering, sitting lower than
  // the Arabic drawing. Its font and size are on the SVG text (SETTLED_WORD).
  settledWord: {
    marginTop: 38,
  },
  settledSubtitle: {
    marginTop: 16,
    fontFamily: t.fontFamily,
    fontSize: 14,
    textAlign: 'center',
  },
  settledSubtitleEn: {
    marginTop: 25,
  },
}));
