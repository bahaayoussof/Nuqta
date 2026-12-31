import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FadeIn } from '@/components/FadeIn';
import { Icon, type IconName } from '@/components/Icon';
import { useCentredLabel } from '@/components/opticalCentring';
import { displayFileName, folderLine } from '@/features/sheetExport/exportFolder';
import { exportFileName } from '@/features/sheetExport/notebookExport';
import { todayIso } from '@/lib/dates';
import {
  canOpenNotebook,
  canShare,
  clearShareCopies,
  exportNotebook,
  openNotebook,
  hasExportData,
  type ExportStage,
  type SavedExport,
  SheetExportError,
  shareNotebook,
} from '@/services/sheetExport/sheetExportService';
import { DIMMED } from '@/theme/fade';
import { createStyles, spacing, useColors } from '@/theme/tokens';

/**
 * Settings → "بياناتك" → "تصدير الشيت" (Zaki, Dec 25). The row saves straight away, in the
 * remembered folder or one asked for the first time. The sheet opens once there is a folder and
 * shows the export's real stages as three lines that tick one after another (look 2 of
 * export-saving-2-ideas.png); each line rises and fades in over 350 ms, its tick fades in over the
 * spinner, and it stays at least 700 ms, without slowing the save itself (Zaki, Dec 31:
 * 207-export-steps.gif). Then the lines cross-fade, in the same card, into what happened: the file
 * and its folder
 * in one card with a small "Change", Share and Open side by side, ✕ to close; or the failed card
 * with another folder and Back. While it saves, ✕ is faded and neither it nor Back closes it.
 * Leaving the folder picker without a folder shows nothing.
 */
export function useNotebookExport(): {
  exportRow: { caption: string | null; onPress: (() => void) | undefined };
  refresh: () => void;
  sheet: ReactNode;
} {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const colors = useColors();
  // Words beside an icon or the spinner; the sizes are `folderText`'s, `changeText`'s and `stepText`'s.
  const centredFolder = useCentredLabel(13);
  const centredChange = useCentredLabel(12.5);
  const centredStep = useCentredLabel(14);
  const reduceMotion = useReduceMotion();
  const language = i18n.language === 'en' ? 'en' : 'ar';

  const contents = useQuery({
    queryKey: ['sheetExport', 'contents'],
    queryFn: hasExportData,
    networkMode: 'always',
    gcTime: 0,
  });

  const [open, setOpen] = useState(false);
  // What the sheet shows: the stages, or the result once every stage reached has been seen.
  const [phase, setPhase] = useState<'progress' | 'saved' | 'failed'>('progress');
  // Stages reached by the export (1 read, 2 build, 3 write) and the line shown up to now.
  const [reached, setReached] = useState(0);
  const [shown, setShownState] = useState(0);
  const shownRef = useRef(0);
  const shownAt = useRef(0);
  const setShown = (n: number) => {
    shownRef.current = n;
    shownAt.current = Date.now();
    setShownState(n);
  };
  const [writeFolder, setWriteFolder] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedExport | null>(null);
  const [result, setResult] = useState<SavedExport | SheetExportError | null>(null);
  const [opens, setOpens] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // The step lines have faded away from over the result.
  const [linesGone, setLinesGone] = useState(false);

  const onStage = (stage: ExportStage, folder?: string | null) => {
    const n = STAGES.indexOf(stage) + 1;
    if (stage === 'write') setWriteFolder(folder ?? null);
    setReached((r) => Math.max(r, n));
    // The first stage opens the sheet (after the picker, when there is one).
    if (n === 1) {
      setOpen(true);
      setPhase('progress');
      setLinesGone(false);
      if (shownRef.current === 0) setShown(1);
    }
  };

  const save = useMutation({
    mutationKey: ['sheetExport', 'save'],
    mutationFn: (how: { pick?: boolean; into?: string }) =>
      exportNotebook(language, todayIso(), { ...how, onStage }),
    networkMode: 'always',
  });

  // Lines tick at their own pace, at least STAGE_MS each; then the result.
  useEffect(() => {
    if (!open || phase !== 'progress' || shown === 0) return;
    const failedNow = result instanceof SheetExportError;
    const doneNow = result !== null && !failedNow;
    const target = doneNow ? STAGES.length : reached;
    const wait = Math.max(0, STAGE_MS - (Date.now() - shownAt.current));
    if (shown < target && !failedNow) {
      const timer = setTimeout(() => setShown(shown + 1), wait);
      return () => clearTimeout(timer);
    }
    if (result !== null) {
      const timer = setTimeout(() => {
        if (result instanceof SheetExportError) {
          setPhase('failed');
        } else {
          setSaved(result);
          setPhase('saved');
        }
      }, wait);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open, phase, shown, reached, result]);

  // A screen reader hears that it saves, then what happened; not each line.
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      announced.current = null;
      return;
    }
    const say =
      phase === 'progress'
        ? t('settings:sheetExport.savingTitle')
        : phase === 'saved'
          ? t('settings:sheetExport.savedTitle')
          : t('settings:sheetExport.failedTitle');
    if (announced.current === say) return;
    announced.current = say;
    AccessibilityInfo.announceForAccessibility(say);
  }, [open, phase, t]);

  const run = (how: { pick?: boolean; into?: string }) => {
    if (save.isPending) return;
    setNote(null);
    setReached(0);
    setShown(0);
    setResult(null);
    save.mutate(how, {
      onSuccess: (outcome) => {
        // No folder picked: an open "saved" sheet stays as it was; otherwise nothing shows.
        if (outcome.status !== 'saved') return;
        setResult(outcome);
        setOpens(null);
        void canOpenNotebook(outcome).then(setOpens);
      },
      onError: (error) => {
        const failure =
          error instanceof SheetExportError ? error : new SheetExportError('write_failed', error);
        setResult(failure);
        // Failed before any stage (the picker itself): straight to the failed sheet.
        setOpen(true);
        if (shownRef.current === 0) setPhase('failed');
      },
    });
  };
  // The row: a fresh export each time, from nothing on screen.
  const exportNow = () => {
    if (save.isPending) return;
    setSaved(null);
    save.reset();
    run({});
  };
  const saving = open && phase === 'progress';
  // A share's copy goes with the sheet. What it showed stays until the next export, so that it
  // slides out as it was. Nothing closes it while it saves.
  const close = () => {
    if (save.isPending || saving) return;
    setOpen(false);
    clearShareCopies();
  };

  const empty = contents.data === false;
  const exportRow = {
    caption: empty ? t('settings:sheetExport.exportEmpty') : null,
    onPress: empty || save.isPending || !contents.isSuccess ? undefined : exportNow,
  };
  // The same function on every render: Settings runs it from a focus effect that lists it, and a
  // new one each time ran that effect again on every render ("Maximum update depth", Dec 25).
  const { refetch } = contents;
  const refresh = useCallback(() => void refetch({ cancelRefetch: false }), [refetch]);
  const failure = result instanceof SheetExportError ? result : null;

  return { exportRow, refresh, sheet: renderSheet() };

  function renderSheet(): ReactNode {
    let title: string;
    let titleIcon: ReactNode;
    // What happened, inside the card; nothing while it saves.
    let body: ReactNode = null;
    let under: ReactNode = null;
    let buttons: PairButton[];

    if (phase === 'failed' && failure) {
      const read = failure.category === 'read_failed';
      title = t('settings:sheetExport.failedTitle');
      titleIcon = <Icon name="dangerCircle" size={TITLE_ICON} color={colors.error} />;
      // X and back close it; the buttons each do something (Zaki, Dec 25: no "رجوع").
      // Try again saves in the same folder, no folder screen; another folder is the main one.
      const again = read || failure.folderUri !== null;
      buttons = read
        ? [
            {
              key: 'again',
              label: t('settings:sheetExport.retry'),
              onPress: () => run({}),
              loading: save.isPending,
            },
          ]
        : [
            {
              key: 'another',
              label: t('settings:sheetExport.pickAnother'),
              onPress: () => run({ pick: true }),
              loading: save.isPending,
            },
            ...(again
              ? [
                  {
                    key: 'again',
                    label: t('settings:sheetExport.retry'),
                    onPress: () => run({ into: failure.folderUri ?? undefined }),
                  },
                ]
              : []),
          ];
      body = (
        <FileRows
          name={exportFileName(language, todayIso())}
          problem={
            read
              ? t('settings:sheetExport.notRead')
              : failure.folder
                ? folderLine(
                    (folder) => t('settings:sheetExport.notSavedIn', { folder }),
                    failure.folder,
                    language,
                  )
                : t('settings:sheetExport.notSavedHere')
          }
        >
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            {t(
              read
                ? 'settings:sheetExport.readHint'
                : again
                  ? 'settings:sheetExport.retryHint'
                  : 'settings:sheetExport.pickHint',
            )}
          </Text>
        </FileRows>
      );
    } else if (phase === 'saved' && saved) {
      const shareNow = async () => {
        setNote(null);
        try {
          await shareNotebook(saved, t('settings:sheetExport.shareTitle'));
        } catch {
          setNote(t('settings:sheetExport.shareFailed'));
        }
      };
      const openNow = async () => {
        setNote(null);
        try {
          await openNotebook(saved);
        } catch {
          setNote(t('settings:sheetExport.openFailed'));
        }
      };
      title = t('settings:sheetExport.savedTitle');
      titleIcon = <Icon name="checkCircle" size={TITLE_ICON} color={colors.success} />;
      const maybe: (PairButton | null)[] = [
        canShare()
          ? {
              key: 'share',
              label: t('settings:sheetExport.share'),
              icon: 'share' as const,
              onPress: shareNow,
            }
          : null,
        opens ? { key: 'open', label: t('settings:sheetExport.open'), onPress: openNow } : null,
      ];
      buttons = maybe.filter((b): b is PairButton => b !== null);
      body = (
        <FileRows name={saved.fileName}>
          <View style={styles.folderRow}>
            <View style={styles.iconSlot}>
              <Icon name="folder" size={FOLDER_ICON} color={colors.textSecondary} />
            </View>
            <View style={styles.fileText}>
              <Text
                style={[styles.folderText, centredFolder, { color: colors.textPrimary }]}
                numberOfLines={1}
              >
                {saved.folder
                  ? folderLine(
                      (folder) => t('settings:sheetExport.folder', { folder }),
                      saved.folder,
                      language,
                    )
                  : t('settings:sheetExport.folderPicked')}
              </Text>
            </View>
            <Pressable
              onPress={save.isPending ? undefined : () => run({ pick: true })}
              accessibilityRole="button"
              accessibilityLabel={t('settings:sheetExport.changeFolder')}
              hitSlop={CHANGE_SLOP}
              style={({ pressed }) => [
                styles.change,
                { borderColor: colors.borderStrong, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Icon name="pen" size={14} color={colors.textPrimary} />
              <Text style={[styles.changeText, centredChange, { color: colors.textPrimary }]}>
                {t('settings:sheetExport.change')}
              </Text>
            </Pressable>
          </View>
        </FileRows>
      );
      if (opens === false) {
        under = (
          <FadeIn duration={FADE_MS} reduceMotion={reduceMotion}>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {t('settings:sheetExport.noOpener')}
            </Text>
          </FadeIn>
        );
      }
    } else {
      title = t('settings:sheetExport.savingTitle');
      titleIcon = <Spinner reduceMotion={reduceMotion} color={colors.textPrimary} />;
      // The buttons of the sheet to come, faded and not pressable, so nothing moves at the end.
      buttons = [
        {
          key: 'share',
          label: t('settings:sheetExport.share'),
          icon: 'share',
          onPress: () => undefined,
          disabled: true,
        },
        {
          key: 'open',
          label: t('settings:sheetExport.open'),
          onPress: () => undefined,
          disabled: true,
        },
      ];
    }

    // The lines stay over the result while they fade away from it.
    const progressing = body === null;
    const showLines = progressing || (shown > 0 && !linesGone && !reduceMotion);
    const lines = [
      t('settings:sheetExport.stepRead'),
      t('settings:sheetExport.stepBuild'),
      writeFolder
        ? folderLine(
            (folder) => t('settings:sheetExport.stepWrite', { folder }),
            writeFolder,
            language,
          )
        : t('settings:sheetExport.stepWriteHere'),
    ];

    return (
      <BottomSheet
        visible={open}
        title={title}
        titleFadeMs={progressing || reduceMotion ? undefined : FADE_MS}
        titleIcon={
          <FadeIn key={`icon-${phase}`} duration={FADE_MS} reduceMotion={reduceMotion}>
            {titleIcon}
          </FadeIn>
        }
        closeAccessibilityLabel={t('settings:sheetExport.close')}
        onClose={close}
        cancelDisabled={saving}
        card={false}
        footerGap={spacing.space3}
        errorText={phase === 'saved' ? note : null}
        confirm={
          buttons.length > 0 ? (
            // From the faded look of the saving state, so they brighten instead of switching.
            <FadeIn
              key={`buttons-${phase}`}
              duration={FADE_MS}
              reduceMotion={reduceMotion}
              from={progressing ? 1 : DIMMED}
            >
              <Pair buttons={buttons} />
            </FadeIn>
          ) : undefined
        }
      >
        {/* One card all along: its background stays while what is inside cross-fades. */}
        <Card style={styles.card}>
          {body ? (
            <FadeIn key={`body-${phase}`} duration={FADE_MS} reduceMotion={reduceMotion}>
              <View style={styles.cardInner}>{body}</View>
            </FadeIn>
          ) : null}
          {showLines ? (
            <FadeAway key="lines" away={!progressing} onGone={() => setLinesGone(true)}>
              <View style={[styles.cardInner, styles.steps]}>
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  {/* Only the lines reached so far: the next one rises in under the one just
                      ticked (Zaki, Dec 25 and 31); the card keeps room for all three. */}
                  {lines.slice(0, shown).map((line, i) => {
                    const now = i + 1 === shown;
                    return (
                      <FadeIn
                        key={i}
                        duration={FADE_MS}
                        rise={LINE_RISE}
                        reduceMotion={reduceMotion}
                      >
                        <View style={styles.stepRow}>
                          <StepMark
                            done={!now}
                            reduceMotion={reduceMotion}
                            color={colors.textPrimary}
                          />
                          <Text
                            style={[
                              styles.stepText,
                              now && styles.stepNow,
                              centredStep,
                              { color: colors.textPrimary },
                            ]}
                            numberOfLines={1}
                          >
                            {line}
                          </Text>
                        </View>
                      </FadeIn>
                    );
                  })}
                </View>
              </View>
            </FadeAway>
          ) : null}
        </Card>
        {under}
      </BottomSheet>
    );
  }
}

const STAGES: ExportStage[] = ['read', 'build', 'write'];
/** Each line stays at least this long, so the steps don't rush by (Zaki, Dec 25 and 31). */
export const STAGE_MS = 700;
export const FADE_MS = 350;
/** How far a new line comes up as it fades in: 24px on a 1080-wide screen. */
const LINE_RISE = 8;
const STEP_ICON = 20;

/** The phone's "remove animations" setting. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) setReduce(v);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/** Fades what it holds away when `away`, laid over what comes in its place. */
function FadeAway({
  away,
  onGone,
  children,
}: {
  away: boolean;
  onGone: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const [opacity] = useState(() => new Animated.Value(1));
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    if (!away) {
      opacity.setValue(1);
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) gone.current();
    });
    return () => animation.stop();
  }, [away, opacity]);
  return (
    <Animated.View
      style={[away && styles.over, { opacity }]}
      pointerEvents={away ? 'none' : 'auto'}
    >
      {children}
    </Animated.View>
  );
}

/** A line's mark: the spinner, then the tick fading in over its place while it fades out. */
function StepMark({
  done,
  reduceMotion,
  color,
}: {
  done: boolean;
  reduceMotion: boolean;
  color: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [tick] = useState(() => new Animated.Value(done ? 1 : 0));
  // The spinner is taken away once the tick covers it.
  const [ticked, setTicked] = useState(done);
  useEffect(() => {
    if (!done) return;
    if (reduceMotion) {
      tick.setValue(1);
      return;
    }
    const animation = Animated.timing(tick, {
      toValue: 1,
      duration: FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setTicked(true);
    });
    return () => animation.stop();
  }, [done, reduceMotion, tick]);
  return (
    <View style={styles.mark}>
      {done && (ticked || reduceMotion) ? null : (
        <Animated.View
          style={[
            styles.markFill,
            { opacity: tick.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
          ]}
        >
          <Spinner reduceMotion={reduceMotion} color={color} />
        </Animated.View>
      )}
      {done ? (
        <Animated.View style={[styles.markFill, { opacity: tick }]}>
          <Icon name="checkCircle" size={STEP_ICON} color={colors.success} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The turning ring of the line being done; a still ring with reduced motion. */
function Spinner({ reduceMotion, color }: { reduceMotion: boolean; color: string }) {
  const styles = useStyles();
  if (reduceMotion) return <View style={[styles.stepDot, { borderColor: color }]} />;
  return <ActivityIndicator size={STEP_ICON} color={color} />;
}

/** The sheets' two-button row height. */
const PAIR_HEIGHT = 48;
const TITLE_ICON = 22;
const FILE_ICON = 22;
const FOLDER_ICON = 20;
// "تغيير" draws 28 high; the slop makes its touch area 44 (owner, Dec 25: a small button).
const CHANGE_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** Share / Open (or Pick another folder / Back) on one line, the filled one first (owner). */
type PairButton = {
  key: string;
  label: string;
  onPress: () => unknown;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
};

function Pair({ buttons }: { buttons: PairButton[] }) {
  const styles = useStyles();
  return (
    <View style={styles.pair}>
      {buttons.map((b, i) => (
        <View key={b.key} style={styles.slot}>
          <Button
            label={b.label}
            icon={b.icon}
            variant={i === 0 ? 'primary' : 'outline'}
            height={PAIR_HEIGHT}
            loading={b.loading}
            disabled={b.disabled}
            onPress={() => void b.onPress()}
          />
        </View>
      ))}
    </View>
  );
}

/**
 * The file card's rows (look 2 of export-sheets-3-looks.png, made smaller, name only, no square behind
 * the icon; Zaki, Dec 25): the spreadsheet icon and the file's name, then a line under a divider.
 * Saved: green icon. Failed: grey icon and a short red line under the name.
 */
function FileRows({
  name,
  problem,
  children,
}: {
  name: string;
  problem?: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  // Beside the file's icon; with the red line under it, the two are centred as they are.
  const centred = useCentredLabel(14);
  return (
    <>
      <View style={styles.fileRow}>
        <View style={styles.iconSlot}>
          <Icon
            name="fileSheet"
            size={FILE_ICON}
            color={problem ? colors.textSecondary : colors.success}
          />
        </View>
        <View style={styles.fileText}>
          <Text
            style={[
              styles.fileName,
              !problem && centred,
              { color: problem ? colors.textSecondary : colors.textPrimary },
            ]}
            numberOfLines={2}
            accessibilityLabel={name}
          >
            {displayFileName(name)}
          </Text>
          {problem ? (
            <Text style={[styles.problem, { color: colors.error }]}>{problem}</Text>
          ) : null}
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: colors.divider }]} />
      {children}
    </>
  );
}

const useStyles = createStyles((t) => ({
  pair: { flexDirection: 'row', gap: spacing.space3 },
  // As tall as the saved file card (48 + 1 + 48), so the fade into it doesn't move anything.
  steps: { minHeight: 97, justifyContent: 'flex-start', paddingVertical: spacing.space1 },
  over: { position: 'absolute', top: 0, left: 0, right: 0 },
  mark: { width: 24, height: STEP_ICON },
  markFill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, minHeight: 29 },
  stepText: { flex: 1, fontFamily: t.fontFamily, fontSize: 14, lineHeight: 20 },
  stepNow: { fontWeight: t.typography.bodyStrong.fontWeight },
  stepDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  slot: { flex: 1 },
  card: { marginHorizontal: spacing.space4 },
  // The card's side padding, on what is inside, so the fading lines sit exactly where they were.
  cardInner: { paddingHorizontal: spacing.space3 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingVertical: spacing.space3 + 2,
  },
  // Both icons in one 24-wide column, so the file and the folder line up.
  iconSlot: { width: 24, alignItems: 'center' },
  fileText: { flex: 1, alignItems: 'flex-start' },
  fileName: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  problem: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    marginTop: 2,
  },
  divider: { height: StyleSheet.hairlineWidth },
  // Same space above and below "تغيير".
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingVertical: spacing.space2 + 2,
  },
  folderText: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    lineHeight: 20,
  },
  change: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 28,
    minWidth: 64,
    justifyContent: 'center',
    paddingHorizontal: spacing.space2 + 2,
    borderWidth: 1,
    borderRadius: 9,
  },
  changeText: {
    fontFamily: t.fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  hint: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    lineHeight: 20,
    paddingVertical: spacing.space3,
    alignSelf: 'flex-start',
  },
  note: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    paddingHorizontal: spacing.space4,
    paddingTop: spacing.space3,
    alignSelf: 'flex-start',
  },
}));
