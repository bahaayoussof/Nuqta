import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { FormGroup } from '@/design-system/FormGroup';
import { Icon } from '@/design-system/Icon';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import {
  inactiveStoreReadable,
  listInactiveStores,
  removeInactiveStore,
} from '@/services/local/accountStore';

import { ConfirmSequence } from './SignOutDialogs';
import { removalConfirmations } from './useSignOutFlow';

const KEY = ['inactiveStores'];

/**
 * T067 "Remove saved data from another account" (FR-017e): date label only, no account identity,
 * count or record content; nothing is removed without the confirmation. 007 (FR-025i.2): a store
 * this version cannot read gets the two unknown-count confirmations instead of the single one.
 *
 * Rendered on Settings as a compact one-line warning card above the account row; tapping it opens
 * a bottom sheet with one row per saved dataset and a primary "Delete all" action.
 */
export function OtherAccountData() {
  const styles = useStyles();
  const { t, i18n } = useTranslation('sync');
  const colors = useColors();
  const queryClient = useQueryClient();
  const { data: stores = [] } = useQuery({
    queryKey: KEY,
    queryFn: listInactiveStores,
    networkMode: 'always', // local read
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [target, setTarget] = useState<{ userIds: string[]; readable: boolean } | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);

  if (stores.length === 0) return null;

  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';

  const ask = async (userIds: string[]) => {
    const readables = await Promise.all(userIds.map((id) => inactiveStoreReadable(id)));
    setTarget({ userIds, readable: readables.every(Boolean) });
    setStep(0);
  };

  const remove = async () => {
    if (!target) return;
    setRemoving(true);
    try {
      for (const userId of target.userIds) {
        await removeInactiveStore(userId);
      }
      await queryClient.invalidateQueries({ queryKey: KEY });
      if (target.userIds.length >= stores.length) {
        setSheetOpen(false);
      }
    } finally {
      setRemoving(false);
      setStep(null);
      setTarget(null);
    }
  };

  const formatInactiveDate = (inactiveSince: number | null) =>
    inactiveSince
      ? new Date(inactiveSince).toLocaleDateString(i18n.language, {
          numberingSystem: 'latn', // FR-013: Western digits whatever the ICU default
        })
      : t('issues.emptyValue');

  return (
    <>
      <Pressable
        onPress={() => setSheetOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('otherData.title')}
        style={({ pressed }) => [styles.cardShadow, pressed ? styles.pressed : null]}
      >
        <View style={styles.borderFrame}>
          <Svg style={StyleSheet.absoluteFill} accessible={false}>
            <Defs>
              <LinearGradient id="otherDataBorder" x1="0.09" y1="0.21" x2="0.91" y2="0.79">
                <Stop offset="0" stopColor="rgba(242, 109, 109, 0.95)" />
                <Stop offset="0.42" stopColor="rgba(242, 109, 109, 0.10)" />
                <Stop offset="1" stopColor="rgba(242, 109, 109, 0.55)" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#otherDataBorder)" />
          </Svg>
          <View style={styles.surface}>
            <Svg style={StyleSheet.absoluteFill} accessible={false}>
              <Defs>
                <LinearGradient id="otherDataSurface" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#1A1D25" />
                  <Stop offset="1" stopColor="#12141A" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#otherDataSurface)" />
            </Svg>
            <Icon name="alert" size={24} color="#FF8080" />
            <View style={styles.titleSlot}>
              <Text numberOfLines={1} style={styles.cardTitle}>
                {t('otherData.title')}
              </Text>
            </View>
            <Icon name={chevron} size={18} color="rgba(255, 255, 255, 0.55)" />
          </View>
        </View>
      </Pressable>

      <BottomSheet
        visible={sheetOpen && step === null}
        title={t('otherData.title')}
        icon="alert"
        closeAccessibilityLabel={t('issues.cancel')}
        onClose={() => setSheetOpen(false)}
      >
        <FormGroup>
          {stores.map(({ userId, inactiveSince }) => (
            <View key={userId} style={styles.sheetRow}>
              <View style={styles.sheetLabelSlot}>
                <Text style={[styles.sheetItem, { color: colors.textPrimary }]}>
                  {t('otherData.item', { date: formatInactiveDate(inactiveSince) })}
                </Text>
              </View>
              <Button
                label={t('otherData.remove')}
                variant="destructive-outline"
                size="compact"
                fullWidth={false}
                onPress={() => void ask([userId])}
              />
            </View>
          ))}
        </FormGroup>
        <Button
          label={t('otherData.removeAll')}
          variant="primary"
          onPress={() => void ask(stores.map((s) => s.userId))}
        />
      </BottomSheet>

      <ConfirmSequence
        dialogs={removalConfirmations(target?.readable ?? true)}
        step={step}
        onStep={(next) => {
          setStep(next);
          if (next === null) setTarget(null);
        }}
        loading={removing}
        onDone={() => void remove()}
      />
    </>
  );
}

const useStyles = createStyles((t) => ({
  cardShadow: {
    borderRadius: 19,
    boxShadow: '0 8px 24px rgba(242, 109, 109, 0.18)',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  borderFrame: {
    borderRadius: 19,
    padding: 1.5,
    overflow: 'hidden',
  },
  surface: {
    borderRadius: 18,
    overflow: 'hidden',
    paddingVertical: 14,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  titleSlot: {
    flex: 1,
    alignItems: 'flex-start',
  },
  cardTitle: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
  },
  sheetLabelSlot: {
    flex: 1,
    alignItems: 'flex-start',
  },
  sheetItem: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
}));
