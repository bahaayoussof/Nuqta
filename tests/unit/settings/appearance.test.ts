import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';

import {
  APPEARANCE_KEY,
  loadAppearance,
  parseAppearance,
  saveAppearance,
  toColorScheme,
} from '@/features/settings/appearance';

describe('appearance (010 SC-007)', () => {
  let setColorScheme: jest.SpyInstance;

  beforeEach(async () => {
    await AsyncStorage.clear();
    setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('(a) parses unknown values as system and keeps valid ones', () => {
    expect(parseAppearance(null)).toBe('system');
    expect(parseAppearance('')).toBe('system');
    expect(parseAppearance('auto')).toBe('system');
    expect(parseAppearance('DARK')).toBe('system');
    expect(parseAppearance('system')).toBe('system');
    expect(parseAppearance('light')).toBe('light');
    expect(parseAppearance('dark')).toBe('dark');
  });

  it('(b) maps choices to colour schemes', () => {
    expect(toColorScheme('system')).toBe('unspecified');
    expect(toColorScheme('light')).toBe('light');
    expect(toColorScheme('dark')).toBe('dark');
  });

  it('(c) nothing stored → system, follows the phone', async () => {
    await expect(loadAppearance()).resolves.toBe('system');
    expect(setColorScheme).toHaveBeenCalledWith('unspecified');
  });

  it.each(['dark', 'light'] as const)('(d) %s stored → fixed mode', async (choice) => {
    await AsyncStorage.setItem(APPEARANCE_KEY, choice);
    await expect(loadAppearance()).resolves.toBe(choice);
    expect(setColorScheme).toHaveBeenCalledWith(choice);
  });

  it('(e) read error → system, no throw', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('boom'));
    await expect(loadAppearance()).resolves.toBe('system');
    expect(setColorScheme).toHaveBeenCalledWith('unspecified');
  });

  it('(f) save applies the scheme before writing', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear(); // the mock store's setItem keeps calls from earlier cases
    await saveAppearance('dark');
    expect(setColorScheme).toHaveBeenCalledWith('dark');
    expect(setItem).toHaveBeenCalledWith('nuqta.appearance', 'dark');
    expect(setColorScheme.mock.invocationCallOrder[0]).toBeLessThan(
      setItem.mock.invocationCallOrder[0],
    );
  });

  it('(g) write error resolves and the scheme was still applied', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(saveAppearance('light')).resolves.toBeUndefined();
    expect(setColorScheme).toHaveBeenCalledWith('light');
    warn.mockRestore();
  });

  it('(h) save then load restores the choice', async () => {
    await saveAppearance('dark');
    setColorScheme.mockClear();
    await expect(loadAppearance()).resolves.toBe('dark');
    expect(setColorScheme).toHaveBeenCalledWith('dark');
  });
});
