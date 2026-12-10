import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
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
  const [target, setTarget] = useState<{ userId: string; readable: boolean } | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);

  if (stores.length === 0) return null;

  const ask = async (userId: string) => {
    setTarget({ userId, readable: await inactiveStoreReadable(userId) });
    setStep(0);
  };

  const remove = async () => {
    if (!target) return;
    setRemoving(true);
    try {
      await removeInactiveStore(target.userId);
      await queryClient.invalidateQueries({ queryKey: KEY });
    } finally {
      setRemoving(false);
      setStep(null);
      setTarget(null);
    }
  };

  return (
    <View style={styles.section}>
      <Text style={[styles.title, { color: colors.textSecondary }]}>{t('otherData.title')}</Text>
      {stores.map(({ userId, inactiveSince }) => (
        <View key={userId} style={styles.row}>
          <Text style={[styles.item, { color: colors.textPrimary }]}>
            {t('otherData.item', {
              date: inactiveSince
                ? new Date(inactiveSince).toLocaleDateString(i18n.language, {
                    numberingSystem: 'latn', // FR-013: Western digits whatever the ICU default
                  })
                : t('issues.emptyValue'),
            })}
          </Text>
          <Button
            label={t('otherData.remove')}
            variant="destructive-outline"
            onPress={() => void ask(userId)}
          />
        </View>
      ))}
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
    </View>
  );
}

const useStyles = createStyles((t) => ({
  section: {
    gap: spacing.space2,
    paddingHorizontal: spacing.space6,
    paddingBottom: spacing.space3,
  },
  row: {
    gap: spacing.space2,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  item: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
}));
