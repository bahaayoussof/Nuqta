import { act, create } from 'react-test-renderer';

import { createStyles, languageTokens } from '@/design-system/tokens';
import i18n from '@/i18n';

/** 011 T009 — per-language style sheets carry today's exact values; Arabic unchanged. */

// Today's values, copied from tokens.ts before 011 (Arabic: weight600 = '500', Tajawal).
const base = {
  display: { fontSize: 36, fontWeight: '700', lineHeight: 46, letterSpacing: -0.5 },
  displayMobile: { fontSize: 30, fontWeight: '700', lineHeight: 38, letterSpacing: -0.5 },
  title: { fontSize: 20, fontWeight: '700', lineHeight: 30 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 22 },
  secondary: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  caption: { fontSize: 11, fontWeight: '500', lineHeight: 16 },
  amountLarge: { fontSize: 32, fontWeight: '700', lineHeight: 40, letterSpacing: -0.5 },
  amountMedium: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
};
const withWeight = (w: '500' | '600') => ({
  ...base,
  headline: { fontSize: 17, fontWeight: w, lineHeight: 24 },
  bodyStrong: { fontSize: 15, fontWeight: w, lineHeight: 22 },
  amountSmall: { fontSize: 15, fontWeight: w, lineHeight: 20 },
});

describe('createStyles (011)', () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
  });

  it('Arabic tokens equal the pre-011 Arabic values exactly', () => {
    expect(languageTokens.ar.isArabic).toBe(true);
    expect(languageTokens.ar.fontFamily).toBe('Tajawal');
    expect(languageTokens.ar.typography).toEqual(withWeight('500'));
  });

  it('English tokens: system font, 600 weights', () => {
    expect(languageTokens.en.isArabic).toBe(false);
    expect(languageTokens.en.fontFamily).toBeUndefined();
    expect(languageTokens.en.typography).toEqual(withWeight('600'));
  });

  it('the hook returns a cached sheet per language and switches live', async () => {
    const useStyles = createStyles((t) => ({
      title: { fontFamily: t.fontFamily, ...t.typography.headline },
    }));
    const seen: object[] = [];
    function Probe() {
      seen.push(useStyles());
      return null;
    }
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    let root!: ReturnType<typeof create>;
    act(() => {
      root = create(<Probe />);
    });
    act(() => root.update(<Probe />));
    expect(seen[1]).toBe(seen[0]);
    expect(seen[0]).toEqual({
      title: { fontFamily: 'Tajawal', fontSize: 17, fontWeight: '500', lineHeight: 24 },
    });

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    const en = seen[seen.length - 1];
    expect(en).not.toBe(seen[0]);
    expect(en).toEqual({
      title: { fontFamily: undefined, fontSize: 17, fontWeight: '600', lineHeight: 24 },
    });
    act(() => root.unmount());
  });
});
