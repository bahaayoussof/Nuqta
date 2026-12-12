import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { BottomSheet } from '@/design-system/BottomSheet';
import { Button } from '@/design-system/Button';
import { FormGroup } from '@/design-system/FormGroup';
import { TextInput } from '@/design-system/TextInput';
import { createStyles, spacing } from '@/design-system/tokens';

export type NameSheetProps = {
  visible: boolean;
  /** The name the field starts with each time the sheet opens. */
  initial?: string;
  title: string;
  subtitle: string;
  buttonLabel: string;
  onClose: () => void;
  /** Called with the trimmed name; the button waits for a non-empty one. */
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
  const styles = useStyles();
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  // Each opening starts from `initial` (adjusting state while rendering, not in an effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setName(initial);
  }

  return (
    <BottomSheet
      visible={visible}
      title={title}
      subtitle={subtitle}
      icon="user"
      closeAccessibilityLabel={t('backup:start.nameClose')}
      onClose={onClose}
    >
      <View style={styles.sheet}>
        <FormGroup>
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
          />
        </FormGroup>
        <Button
          label={buttonLabel}
          disabled={name.trim().length === 0}
          onPress={() => onSave(name.trim())}
        />
      </View>
    </BottomSheet>
  );
}

const useStyles = createStyles(() => ({
  sheet: { gap: spacing.space4 },
}));
