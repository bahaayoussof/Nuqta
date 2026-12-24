import { useTranslation } from 'react-i18next';

import { BottomSheet } from './BottomSheet';

export interface DiscardSheetProps {
  visible: boolean;
  onStay: () => void;
  onDiscard: () => void;
}

/** "Close without saving?" over a form with unsaved text (`useLeaveGuard`). */
export function DiscardSheet({ visible, onStay, onDiscard }: DiscardSheetProps) {
  const { t } = useTranslation('common');
  return (
    <BottomSheet
      visible={visible}
      title={t('discard.title')}
      message={t('discard.body')}
      closeAccessibilityLabel={t('discard.stay')}
      cancelLabel={t('discard.stay')}
      onClose={onStay}
      primaryAction={{
        label: t('discard.confirm'),
        tone: 'destructive',
        onPress: onDiscard,
      }}
    />
  );
}
