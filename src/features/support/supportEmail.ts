import type { TFunction } from 'i18next';

import { SUPPORT_EMAIL, type SupportDraft } from '@/services/support/supportSender';

export type SupportKind = 'complaint' | 'question';
export const SUPPORT_KINDS: SupportKind[] = ['complaint', 'question'];

export interface SupportFormValues {
  kind: SupportKind;
  name: string;
  message: string;
  imageUris: string[];
}

/** App version, quick update and the phone's system, so a reply can match what the user runs. */
export interface SupportContext {
  appVersion: string;
  /** The quick update's number as About shows it ("1.2.0.1"), or null on the APK's own code. */
  update: string | null;
  os: string;
  /** Android's own version, such as 15 (`phoneSystem`), not its internal number 35. */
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
 * then the name, the kind, the message, and the app version, the quick update and the phone system
 * at the end.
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
    context.update
      ? t('settings:support.mail.update', { update: context.update })
      : t('settings:support.mail.noUpdate'),
    t('settings:support.mail.device', { os: context.os, version: context.osVersion }),
  ];
  return { subject, body: lines.join('\n'), imageUris: values.imageUris };
}

/**
 * The whole message for the user to paste into any mail app when the phone has none to open
 * (spec 022 DC-004): the address, the subject, then the body.
 */
export function supportCopyText(t: TFunction, draft: SupportDraft): string {
  return [
    t('settings:support.copyTo', { email: SUPPORT_EMAIL }),
    t('settings:support.copySubject', { subject: draft.subject }),
    '',
    draft.body,
  ].join('\n');
}
