import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { Dialog } from '@/design-system/Dialog';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { listInactiveStores, removeInactiveStore } from '@/services/local/accountStore';

const KEY = ['inactiveStores'];

/**
 * T067 "Remove saved data from another account" (FR-017e): date label only, no account identity,
 * count or record content; nothing is removed without the confirmation.
 */
export function OtherAccountData() {
  const { t, i18n } = useTranslation('sync');
  const colors = useColors();
  const queryClient = useQueryClient();
  const { data: stores = [] } = useQuery({
    queryKey: KEY,
    queryFn: listInactiveStores,
    networkMode: 'always', // local read
  });
  const [target, setTarget] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  if (stores.length === 0) return null;

  const remove = async () => {
    if (!target) return;
    setRemoving(true);
    try {
      await removeInactiveStore(target);
      await queryClient.invalidateQueries({ queryKey: KEY });
    } finally {
      setRemoving(false);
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
                ? new Date(inactiveSince).toLocaleDateString(i18n.language)
                : t('issues.emptyValue'),
            })}
          </Text>
          <Button
            label={t('otherData.remove')}
            variant="destructive-outline"
            onPress={() => setTarget(userId)}
          />
        </View>
      ))}
      <Dialog
        visible={target !== null}
        title={t('otherData.confirmTitle')}
        description={t('otherData.confirmBody')}
        cancelLabel={t('issues.cancel')}
        confirmLabel={t('otherData.remove')}
        confirmLoading={removing}
        onCancel={() => setTarget(null)}
        onConfirm={() => void remove()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.space2,
    paddingHorizontal: spacing.space6,
    paddingBottom: spacing.space3,
  },
  row: {
    gap: spacing.space2,
  },
  title: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  item: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
});
