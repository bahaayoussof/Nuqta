import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon } from '@/components/Icon';
import { textLiftEm } from '@/components/opticalCentring';
import { backupsSettled } from '@/services/backup/backupQueue';
import { createStyles, icon, spacing, useColors, useLanguageTokens } from '@/theme/tokens';

import { applyApkUpdate, downloadApkUpdate, retryApkUpdate, useApkUpdate } from './apkUpdate';
import {
  downloadLargeUpdate,
  restartForAppUpdate,
  retryAppUpdate,
  useAppUpdate,
} from './appUpdate';
import { canCheckForUpdates, checkForUpdatesNow } from './checkNow';
import { runningOtaNumber } from './runningUpdate';

/** What the user's own check is doing; anything found or coming in shows from the stores. */
type Check = 'idle' | 'searching' | 'none' | 'error' | 'unavailable';

interface RowState {
  /** The small line under the version. */
  note?: string;
  tone?: 'muted' | 'success' | 'error';
  /** The words at the row's end that act; none while something is under way. */
  action?: { label: string; onPress: () => void; bright?: boolean };
  spinner?: boolean;
  /** A download is under way: 0–100, or null when how far it is can't be known. */
  download?: number | null;
}

/**
 * Debug builds only: `EXPO_PUBLIC_TEST_UPDATE_ROW=1` makes a tap on the row show its next stage,
 * since a debug build can't check for updates.
 */
const PREVIEW = __DEV__ && process.env.EXPO_PUBLIC_TEST_UPDATE_ROW === '1';

/**
 * Settings' update row (1.2.0; Zaki, Dec 27): the version with its update number, as About reads
 * it, and at the end the words to check for an update. The same row then says how that went, rings
 * its icon as a download comes in, and offers the restart. It uses the same update code as Home's sheet, so
 * what one finds or downloads the other shows too.
 */
export function UpdateRow({ version }: { version: string }) {
  const number = runningOtaNumber(version);
  return PREVIEW ? <PreviewRow number={number} /> : <LiveRow number={number} />;
}

function LiveRow({ number }: { number: string }) {
  const { t } = useTranslation();
  const [check, setCheck] = useState<Check>('idle');
  const ota = useAppUpdate((s) => s.phase);
  const apk = useApkUpdate((s) => s.phase);
  const apkPercent = useApkUpdate((s) => s.percent);
  const failedStep = useApkUpdate((s) => s.failedStep);

  const focused = useRef(true);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
        // An answer is for this visit: next time the row offers to check again.
        setCheck((c) => (c === 'searching' ? c : 'idle'));
      };
    }, []),
  );
  // Asked again right before a restart or an install: not over another screen the user moved to.
  const stillHere = () => focused.current && AppState.currentState !== 'background';

  const searchNow = async () => {
    if (!canCheckForUpdates()) return setCheck('unavailable');
    setCheck('searching');
    setCheck((await checkForUpdatesNow()) ? 'none' : 'error');
  };
  const onCheck = () => void searchNow();
  const restart = async () => {
    await backupsSettled();
    if (stillHere()) await restartForAppUpdate();
  };
  const install = async () => {
    await backupsSettled();
    if (stillHere()) await applyApkUpdate(stillHere);
  };

  const retry = (onPress: () => void) => ({ label: t('settings:update.retry'), onPress });
  const downloading = (percent: number | null): RowState => ({
    note:
      percent === null
        ? t('home:update.downloading')
        : t('home:update.downloadingPercent', { percent }),
    download: percent,
  });
  const found = (onPress: () => void): RowState => ({
    note: t('settings:update.found'),
    tone: 'success',
    action: { label: t('settings:update.get'), onPress, bright: true },
  });

  const state = ((): RowState => {
    // The OTA side goes first, as on Home's sheet.
    if (ota === 'downloading') return downloading(null);
    if (ota === 'ready') {
      return {
        note: t('settings:update.ready'),
        tone: 'success',
        action: {
          label: t('settings:update.restart'),
          onPress: () => void restart(),
          bright: true,
        },
      };
    }
    if (check === 'searching') return { note: t('settings:update.searching'), spinner: true };
    if (ota === 'large') return found(() => void downloadLargeUpdate());
    if (ota === 'failed') {
      return {
        note: t('home:update.failed'),
        tone: 'error',
        action: retry(() => void retryAppUpdate()),
      };
    }
    if (apk === 'downloading') return downloading(apkPercent);
    // A new APK closes the app to install and doesn't reopen it, so it says Install.
    if (apk === 'downloaded') {
      return {
        note: t('settings:update.ready'),
        tone: 'success',
        action: {
          label: t('settings:update.install'),
          onPress: () => void install(),
          bright: true,
        },
      };
    }
    if (apk === 'installing') return { note: t('settings:update.installing'), spinner: true };
    if (apk === 'available') return found(() => void downloadApkUpdate());
    if (apk === 'failed') {
      const key =
        failedStep === 'install'
          ? 'home:apk.failedInstall'
          : failedStep === 'open'
            ? 'home:apk.failedOpen'
            : 'home:apk.failedDownload';
      return { note: t(key), tone: 'error', action: retry(() => void retryApkUpdate()) };
    }
    if (check === 'error') {
      return { note: t('settings:update.error'), tone: 'error', action: retry(onCheck) };
    }
    const action = { label: t('settings:update.check'), onPress: onCheck };
    if (check === 'none') return { note: t('settings:update.none'), tone: 'success', action };
    if (check === 'unavailable') return { note: t('settings:update.unavailable'), action };
    return { action };
  })();

  return <Row number={number} {...state} />;
}

/** The stages in order, for the debug preview. */
function PreviewRow({ number }: { number: string }) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const word = (label: string, bright = false) => ({ label, bright, onPress: () => next() });
  const stages: RowState[] = [
    { action: word(t('settings:update.check')) },
    { note: t('settings:update.searching'), spinner: true },
    {
      note: t('settings:update.none'),
      tone: 'success',
      action: word(t('settings:update.check')),
    },
    {
      note: t('settings:update.found'),
      tone: 'success',
      action: word(t('settings:update.get'), true),
    },
    { note: t('home:update.downloadingPercent', { percent: 62 }), download: 62 },
    {
      note: t('settings:update.ready'),
      tone: 'success',
      action: word(t('settings:update.restart'), true),
    },
    {
      note: t('settings:update.error'),
      tone: 'error',
      action: word(t('settings:update.retry')),
    },
  ];
  const next = () => setAt((i) => (i + 1) % stages.length);
  // The whole row moves on too: some stages have no words to tap.
  return (
    <Pressable onPress={next}>
      <Row number={number} {...stages[at]} />
    </Pressable>
  );
}

function Row({
  number,
  note,
  tone = 'muted',
  action,
  spinner,
  download,
}: RowState & { number: string }) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { fontFamily, typography } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  // One line: the icon lines up with the text, as in the other rows (see SettingsRow).
  const lift = note
    ? undefined
    : {
        transform: [
          { translateY: -typography.bodyStrong.fontSize * fontScale * textLiftEm(fontFamily) },
        ],
      };
  const toneColor = { muted: colors.textMuted, success: colors.success, error: colors.error }[tone];

  return (
    <View testID="update-row" style={styles.row}>
      <View style={lift}>
        <Icon
          name="cloudDownload"
          size={icon.size - spacing.space1}
          color={tone === 'success' ? colors.success : colors.textSecondary}
        />
        {download === undefined ? null : <DownloadRing percent={download} />}
      </View>
      {/* `flex-start`: RTL start alignment follows the app language (bug-035). */}
      <View accessible style={styles.labelSlot}>
        <Text style={[styles.label, { color: colors.textPrimary }]}>
          {t('settings:update.version', { number })}
        </Text>
        {note ? (
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: toneColor }]}>
            {note}
          </Text>
        ) : null}
      </View>
      {spinner ? (
        <ActivityIndicator size="small" color={colors.textMuted} />
      ) : action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          hitSlop={spacing.space2}
          style={styles.action}
        >
          <Text
            style={[
              styles.actionText,
              { color: action.bright ? colors.textPrimary : colors.textMuted },
              action.bright && styles.actionBright,
            ]}
          >
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const RING = 32;
const RING_STROKE = 2.5;

/**
 * A download, as a ring around the row's icon (Zaki, Dec 27: look 5). Without a percent it spins:
 * an update over the air counts files, not bytes.
 */
function DownloadRing({ percent }: { percent: number | null }) {
  const styles = useStyles();
  const colors = useColors();
  const centre = RING / 2;
  const radius = (RING - RING_STROKE) / 2;
  const around = 2 * Math.PI * radius;
  return (
    <View testID="update-ring" pointerEvents="none" style={styles.ring}>
      {percent === null ? (
        <ActivityIndicator size={RING} color={colors.success} />
      ) : (
        <Svg width={RING} height={RING}>
          <Circle
            cx={centre}
            cy={centre}
            r={radius}
            fill="none"
            stroke={colors.borderDefault}
            strokeWidth={RING_STROKE}
          />
          {/* From the top, clockwise. */}
          <Circle
            cx={centre}
            cy={centre}
            r={radius}
            fill="none"
            stroke={colors.success}
            strokeWidth={RING_STROKE}
            strokeDasharray={`${(around * percent) / 100} ${around}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${centre} ${centre})`}
          />
        </Svg>
      )}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  // As high as the other Settings rows (46) with the version alone.
  row: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  // Centred on the icon and wider than it, without moving the words beside them.
  ring: {
    position: 'absolute',
    top: (icon.size - spacing.space1 - RING) / 2,
    start: (icon.size - spacing.space1 - RING) / 2,
    width: RING,
    height: RING,
  },
  labelSlot: { flex: 1, alignItems: 'flex-start' },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    lineHeight: t.typography.bodyStrong.lineHeight,
    fontWeight: '500',
  },
  note: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  // Fills the row's height, so there is 44 to press without making the row taller.
  action: {
    minHeight: 46,
    marginVertical: -spacing.space3,
    justifyContent: 'center',
    flexShrink: 0,
  },
  // Small and thin (Zaki, Dec 27: "بخط رفيع").
  actionText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: '400',
  },
  actionBright: { fontSize: t.typography.secondary.fontSize },
}));
