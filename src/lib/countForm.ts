/**
 * Arabic count form for a `<key>.<form>` group: 1 → واحد/واحدة, 2 → dual, 0 and 3–10 → plural,
 * 11–102 → singular, and again from the last two digits: 103–110 → plural, 111–202 → singular. English uses the same keys (each form holds its own wording). Chosen by hand:
 * i18next plurals (a `count` variable) need Intl.PluralRules, which Hermes lacks (cerebrum).
 */
export function countForm(n: number): 'one' | 'two' | 'few' | 'many' {
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  const lastTwo = n % 100;
  return n === 0 || (lastTwo >= 3 && lastTwo <= 10) ? 'few' : 'many';
}
