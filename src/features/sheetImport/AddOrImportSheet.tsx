import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { CardSheet } from '@/components/CardSheet';
import type { IconName } from '@/components/Icon';
import { SettingsRow } from '@/components/SettingsRow';

export interface AddOrImportSheetProps {
  visible: boolean;
  onClose: () => void;
  /** The screen's own add. */
  icon: IconName;
  label: string;
  onAdd: () => void;
}

/**
 * What an empty list's FAB opens (Zaki, Dec 26): the screen's own add, or an import from a sheet,
 * which comes back to the same screen. Once the list has rows, the FAB adds straight away.
 */
export function AddOrImportSheet({ visible, onClose, icon, label, onAdd }: AddOrImportSheetProps) {
  const { t } = useTranslation('common');
  const router = useRouter();
  // Closed first, so the sheet is not still open when the screen comes back.
  const choose = (go: () => void) => () => {
    onClose();
    go();
  };
  return (
    <CardSheet
      visible={visible}
      title={t('add.any')}
      closeAccessibilityLabel={t('transactions:form.close')}
      onClose={onClose}
    >
      <SettingsRow likeTab icon={icon} label={label} onPress={choose(onAdd)} />
      <SettingsRow
        likeTab
        icon="fileSheet"
        label={t('add.import')}
        onPress={choose(() => router.push('/(app)/sheet-import' as Href))}
      />
    </CardSheet>
  );
}
