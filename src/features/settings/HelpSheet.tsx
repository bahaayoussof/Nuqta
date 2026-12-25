import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BottomSheet } from '@/components/BottomSheet';
import { GroupRows } from '@/components/FormGroup';
import type { IconName } from '@/components/Icon';
import { SettingsRow } from '@/components/SettingsRow';

export interface HelpSheetProps {
  visible: boolean;
  onClose: () => void;
  onAbout: () => void;
  onTour: () => void;
  onSupport: () => void;
  onPrivacy: () => void;
}

/**
 * Behind Settings' one "Help and about" row (Zaki, Dec 25: the screen was too long): the four rows
 * about the app itself.
 */
export function HelpSheet({
  visible,
  onClose,
  onAbout,
  onTour,
  onSupport,
  onPrivacy,
}: HelpSheetProps) {
  const { t } = useTranslation('settings');
  // A new sheet, closed from the start, on each choice: it is gone at once instead of sliding down
  // over the screen that opens, and the Settings tab never freezes with the sheet still up.
  const [chosen, setChosen] = useState(0);
  const row = (icon: IconName, label: string, open: () => void) => (
    <SettingsRow
      key={label}
      icon={icon}
      label={label}
      onPress={() => {
        setChosen((n) => n + 1);
        onClose();
        open();
      }}
    />
  );
  return (
    <BottomSheet
      key={chosen}
      visible={visible}
      title={t('rows.help')}
      closeAccessibilityLabel={t('support.close')}
      onClose={onClose}
    >
      <GroupRows>
        {[
          row('book', t('rows.about'), onAbout),
          row('info', t('rows.homeTour'), onTour),
          row('support', t('rows.support'), onSupport),
          row('shield', t('rows.privacy'), onPrivacy),
        ]}
      </GroupRows>
    </BottomSheet>
  );
}
