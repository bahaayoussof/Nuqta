import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BottomSheet } from '@/components/BottomSheet';
import { TextInput } from '@/components/TextInput';
import { cleanName, nameProblem } from '@/lib/names';
import { PERSON_NAME_MAX_LENGTH } from '@/types/persons';

/** The error key of a typed name, or `null`; an empty field shows none (the button waits). */
export function displayNameErrorKey(typed: string, initial = ''): string | null {
  const name = cleanName(typed);
  if (name === '') return null;
  if (name.length > PERSON_NAME_MAX_LENGTH) return 'backup:start.nameTooLong';
  // The name it opened with (an older one, or the Google account's) saves unchanged.
  if (name === cleanName(initial)) return null;
  const problem = nameProblem(name);
  if (problem === 'symbols') return 'backup:start.nameSymbols';
  if (problem === 'tooShort') return 'backup:start.nameTooShort';
  return null;
}

export type NameSheetProps = {
  visible: boolean;
  /** The name the field starts with each time the sheet opens. */
  initial?: string;
  title: string;
  subtitle: string;
  buttonLabel: string;
  onClose: () => void;
  /**
   * Called with the cleaned name (`cleanName`) once it follows the name rule (`lib/names`) or is
   * the unchanged `initial`; otherwise the button shows why under the field.
   */
  onSave: (name: string) => void;
};

/** A bottom sheet with one name field: the start screen asks for it, the account screen edits it. */
export function NameSheet({
  visible,
  initial = '',
  title,
  subtitle,
  buttonLabel,
  onClose,
  onSave,
}: NameSheetProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  // Each opening starts from `initial` (adjusting state while rendering, not in an effect).
  const [wasVisible, setWasVisible] = useState(visible);
  // The error shows once the button was pressed, so typing the first letters shows none.
  const [tried, setTried] = useState(false);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setName(initial);
      setTried(false);
    }
  }

  const cleaned = cleanName(name);
  const errorKey = displayNameErrorKey(name, initial);

  return (
    <BottomSheet
      visible={visible}
      title={title}
      subtitle={subtitle}
      closeAccessibilityLabel={t('backup:start.nameClose')}
      onClose={onClose}
      primaryAction={{
        label: buttonLabel,
        disabled: cleaned === '',
        onPress: () => {
          setTried(true);
          if (errorKey === null) onSave(cleaned);
        },
      }}
    >
      <TextInput
        presentation="grouped"
        leadingIcon="user"
        label={t('backup:start.nameLabel')}
        placeholder={t('backup:start.namePlaceholder')}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        value={name}
        onChangeText={setName}
        errorText={tried && errorKey ? t(errorKey) : undefined}
      />
    </BottomSheet>
  );
}
