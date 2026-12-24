import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { BottomSheet } from '@/components/BottomSheet';
import { DiscardSheet } from '@/components/DiscardSheet';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import type { Person } from '@/types/persons';

import { PersonForm } from './PersonForm';
import { personsListQueryOptions, useSavePerson } from './usePersons';

export interface AddPersonSheetProps {
  visible: boolean;
  /** What was typed in the picker's search: the name starts with it. */
  initialName?: string;
  onClose: () => void;
  /** The saved person; the caller selects them and closes the sheet. */
  onAdded: (person: Person) => void;
}

/** The add-person form in a sheet over the transaction form, which keeps everything typed in it. */
export function AddPersonSheet({ visible, initialName, onClose, onAdded }: AddPersonSheetProps) {
  const { t } = useTranslation('persons');
  const { save, unlock, saving, errorKey } = useSavePerson(undefined, onAdded);
  const { data: people } = useQuery(personsListQueryOptions);
  const guard = useLeaveGuard(onClose, { inSheet: true });

  // The sheet stays mounted after a save, so each opening starts unlocked.
  useEffect(() => {
    if (visible) unlock();
  }, [visible, unlock]);

  return (
    <>
      <BottomSheet
        fill="content"
        card={false}
        visible={visible}
        title={t('form.addSheetTitle')}
        closeAccessibilityLabel={t('form.close')}
        onClose={guard.close}
      >
        <PersonForm
          inSheet
          initialName={initialName}
          people={people}
          onSubmit={save}
          pending={saving}
          errorKey={errorKey}
          onDirtyChange={guard.onDirtyChange}
        />
      </BottomSheet>
      <DiscardSheet {...guard.sheet} />
    </>
  );
}
