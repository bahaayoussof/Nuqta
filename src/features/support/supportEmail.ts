import type { TFunction } from 'i18next';

import type { SupportDraft } from '@/services/support/supportSender';

export type SupportKind = 'complaint' | 'question';
export const SUPPORT_KINDS: SupportKind[] = ['complaint', 'question'];

export interface SupportFormValues {
  kind: SupportKind;
  name: string;
  message: string;
  imageUri: string | null;
}

/** App version and the phone's system, so a reply can match the build the user runs. */
export interface SupportContext {
  appVersion: string;
  os: string;
  osVersion: string;
}

/** The kind's label, with literal keys so the i18n completeness check sees both. */
export function supportKindLabel(t: TFunction, kind: SupportKind): string {
  return kind === 'complaint'
    ? t('settings:support.kinds.complaint')
    : t('settings:support.kinds.question');
}

/**
 * The mail the user will see in their mail app before sending: subject with the kind and name,
 * then the name, the kind, the message, and the app version and phone system at the end.
 */
export function buildSupportDraft(
  t: TFunction,
  values: SupportFormValues,
  context: SupportContext,
): SupportDraft {
  const name = values.name.trim();
  const kind = supportKindLabel(t, values.kind);
  const subject = name
    ? t('settings:support.mail.subject', { kind, name })
    : t('settings:support.mail.subjectNoName', { kind });
  const lines = [
    ...(name ? [t('settings:support.mail.name', { name })] : []),
    t('settings:support.mail.kind', { kind }),
    '',
    values.message.trim(),
    '',
    '—',
    t('settings:support.mail.app', { version: context.appVersion }),
    t('settings:support.mail.device', { os: context.os, version: context.osVersion }),
  ];
  return { subject, body: lines.join('\n'), imageUri: values.imageUri };
}
