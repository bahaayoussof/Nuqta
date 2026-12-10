import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Button } from '@/design-system/Button';
import { spacing, useColors, useLanguageTokens } from '@/design-system/tokens';
import type { BlockedStoreState } from '@/services/local/accountStore';

import { BlockedSignOutDialogs, ConfirmSequence } from './SignOutDialogs';
import { guardView } from './useAccountStore';
import { UNKNOWN_COUNT_CONFIRMATIONS, useSignOutFlow } from './useSignOutFlow';

/**
 * 007 guard screens for a store that stays unopened (contracts/ui-screens.md): update required
 * (Sign out only) and unreadable (Retry + double-confirmed removal, never rebuild). Same layout as
 * the 004 recovery screen (`SessionCheckView`).
 */
export function BlockedStoreView({
  state,
  userId,
  onRetry,
}: {
  state: BlockedStoreState;
  userId: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation('sync');
  const colors = useColors();
  const { fontFamily, typography } = useLanguageTokens();
  const flow = useSignOutFlow();
  const [signingOut, setSigningOut] = useState(false);
  const [confirmStep, setConfirmStep] = useState<number | null>(null);
  const view = guardView(state, false);
  const textStyle = [
    typography.body,
    { fontFamily, color: colors.textPrimary, textAlign: 'center' as const },
  ];

  const buttons = {
    retry: <Button key="retry" label={t('init.retry')} onPress={onRetry} />,
    signOut: (
      <Button
        key="signOut"
        label={t('updateRequired.signOut')}
        onPress={() => setSigningOut(true)}
      />
    ),
    remove: (
      <Button
        key="remove"
        label={t('unreadable.remove')}
        variant="destructive-outline"
        onPress={() => setConfirmStep(0)}
      />
    ),
    rebuild: null, // never offered for a blocked store
  };

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.space4,
        paddingHorizontal: spacing.space6,
        backgroundColor: colors.background,
      }}
    >
      {view.title ? (
        <Text
          style={[typography.title, { fontFamily, color: colors.textPrimary, textAlign: 'center' }]}
          accessibilityRole="header"
        >
          {t(view.title)}
        </Text>
      ) : null}
      <Text style={textStyle} accessibilityLiveRegion="polite">
        {t(view.body)}
      </Text>
      {view.actions.map((a) => buttons[a])}
      <BlockedSignOutDialogs
        flow={flow}
        userId={userId}
        open={signingOut}
        onClose={() => setSigningOut(false)}
      />
      <ConfirmSequence
        dialogs={UNKNOWN_COUNT_CONFIRMATIONS}
        step={confirmStep}
        onStep={setConfirmStep}
        loading={flow.busy === 'remove'}
        onDone={() => void flow.remove(userId).finally(() => setConfirmStep(null))}
      />
    </View>
  );
}
