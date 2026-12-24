// The person form holds new names to the name rule (review Dec 24): a bad name shows its error and
// is never saved; editing a person whose stored name breaks the rule still saves it unchanged.
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PersonForm } from '@/features/persons/PersonForm';
import { personFormValues } from '@/features/persons/schemas';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer | undefined;

afterEach(async () => {
  if (tree) await act(async () => tree?.unmount());
  tree = undefined;
});

const settle = async () => {
  for (let i = 0; i < 5; i++) await act(() => new Promise((r) => setTimeout(r, 0)));
};

async function renderForm(onSubmit: jest.Mock, initialName?: string) {
  const initialValues =
    initialName === undefined
      ? undefined
      : personFormValues({ name: initialName, phone: null, relationship: null, notes: null });
  await act(async () => {
    tree = create(
      <PersonForm
        initialValues={initialValues}
        onSubmit={onSubmit}
        pending={false}
        errorKey={null}
      />,
    );
  });
  const nameInput = () =>
    tree!.root.find((n) => n.props?.label === i18n.t('persons:form.name') && n.props.onChangeText);
  const save = () =>
    tree!.root.find(
      (n) =>
        typeof n.props?.onPress === 'function' && n.props.label === i18n.t('persons:form.save'),
    );
  const texts = () => tree!.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
  return { nameInput, save, texts };
}

test('a new name with a symbol shows the error and is not saved', async () => {
  const onSubmit = jest.fn();
  const form = await renderForm(onSubmit);
  await act(async () => form.nameInput().props.onChangeText('مي؟'));
  await act(async () => form.save().props.onPress());
  await settle();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(form.texts()).toContain(i18n.t('persons:form.nameSymbols'));
  expect(form.nameInput().props.value).toBe('مي؟');
});

test('a one-letter name is refused; a two-letter one saves', async () => {
  const onSubmit = jest.fn();
  const form = await renderForm(onSubmit);
  await act(async () => form.nameInput().props.onChangeText('م'));
  await act(async () => form.save().props.onPress());
  await settle();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(form.texts()).toContain(i18n.t('persons:form.nameTooShort'));
  await act(async () => form.nameInput().props.onChangeText('مي'));
  await act(async () => form.save().props.onPress());
  await settle();
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(onSubmit.mock.calls[0][0].name).toBe('مي');
});

test('editing keeps a stored name that breaks the rule, but refuses a new bad one', async () => {
  const onSubmit = jest.fn();
  const form = await renderForm(onSubmit, 'أم محمد (الجيران)');
  await act(async () => form.save().props.onPress());
  await settle();
  expect(onSubmit).toHaveBeenCalledTimes(1);
  await act(async () => form.nameInput().props.onChangeText('أم محمد (2)'));
  await act(async () => form.save().props.onPress());
  await settle();
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(form.texts()).toContain(i18n.t('persons:form.nameSymbols'));
});
