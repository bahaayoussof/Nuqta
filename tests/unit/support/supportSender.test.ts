// Support form send step (Dec 12): the phone's mail app gets the message prefilled; a plain mail
// link is the fallback; no mail app at all is reported so the screen can show the address.
import * as MailComposer from 'expo-mail-composer';
import { Linking, Platform } from 'react-native';

import { sendSupportMessage, SUPPORT_EMAIL } from '@/services/support/supportSender';

jest.mock('expo-mail-composer', () => ({
  isAvailableAsync: jest.fn(),
  composeAsync: jest.fn(),
  MailComposerStatus: {
    UNDETERMINED: 'undetermined',
    SENT: 'sent',
    SAVED: 'saved',
    CANCELLED: 'cancelled',
  },
}));

const available = MailComposer.isAvailableAsync as jest.Mock;
const compose = MailComposer.composeAsync as jest.Mock;
const draft = {
  subject: 'Nuqta: Question',
  body: 'Hello\nthere',
  imageUris: ['file:///cache/p.jpg'],
};
let openURL: jest.SpyInstance;
const realOS = Platform.OS;
const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

beforeEach(() => {
  setOS('ios');
  available.mockReset();
  compose.mockReset();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(() => {
  openURL.mockRestore();
  setOS(realOS);
});

test('the mail app gets the address, subject, body and picture', async () => {
  available.mockResolvedValue(true);
  compose.mockResolvedValue({ status: 'sent' });
  await expect(sendSupportMessage(draft)).resolves.toBe('sent');
  expect(compose).toHaveBeenCalledWith({
    recipients: ['baha2.youssef@gmail.com'],
    subject: draft.subject,
    body: draft.body,
    attachments: draft.imageUris,
  });
  expect(SUPPORT_EMAIL).toBe('baha2.youssef@gmail.com');
  expect(openURL).not.toHaveBeenCalled();
});

test('iOS: no picture → no attachments; unknown → opened; closing → cancelled', async () => {
  available.mockResolvedValue(true);
  compose.mockResolvedValueOnce({ status: 'undetermined' });
  await expect(sendSupportMessage({ ...draft, imageUris: [] })).resolves.toBe('opened');
  expect(compose.mock.calls[0][0].attachments).toBeUndefined();
  compose.mockResolvedValueOnce({ status: 'cancelled' });
  await expect(sendSupportMessage(draft)).resolves.toBe('cancelled');
  compose.mockResolvedValueOnce({ status: 'saved' });
  await expect(sendSupportMessage(draft)).resolves.toBe('opened');
});

test('no mail composer → a mail link with the subject and body, without the picture', async () => {
  available.mockResolvedValue(false);
  await expect(sendSupportMessage(draft)).resolves.toBe('openedWithoutImage');
  expect(compose).not.toHaveBeenCalled();
  expect(openURL).toHaveBeenCalledWith(
    'mailto:baha2.youssef@gmail.com?subject=Nuqta%3A%20Question&body=Hello%0Athere',
  );
  await expect(sendSupportMessage({ ...draft, imageUris: [] })).resolves.toBe('opened');
});

test('the composer failing falls back to the mail link; nothing opens → unavailable', async () => {
  available.mockResolvedValue(true);
  compose.mockRejectedValue(new Error('no activity'));
  await expect(sendSupportMessage({ ...draft, imageUris: [] })).resolves.toBe('opened');
  openURL.mockRejectedValue(new Error('no handler'));
  await expect(sendSupportMessage(draft)).resolves.toBe('unavailable');
  available.mockRejectedValue(new Error('native module missing'));
  await expect(sendSupportMessage(draft)).resolves.toBe('unavailable');
});

test('spec 022 DC-001: Android always answers "sent", and that is never believed', async () => {
  setOS('android');
  available.mockResolvedValue(true);
  // Android's mail library says "sent" as soon as the mail app or the chooser closes.
  compose.mockResolvedValue({ status: 'sent' });
  await expect(sendSupportMessage(draft)).resolves.toBe('opened');
  await expect(sendSupportMessage({ ...draft, imageUris: [] })).resolves.toBe('opened');
  compose.mockResolvedValue({ status: 'cancelled' });
  await expect(sendSupportMessage(draft)).resolves.toBe('opened');
  expect(compose.mock.calls[0][0].attachments).toEqual(draft.imageUris);
});

test('Android: a plain mail link without the picture still says to add it', async () => {
  setOS('android');
  available.mockResolvedValue(false);
  await expect(sendSupportMessage(draft)).resolves.toBe('openedWithoutImage');
});
