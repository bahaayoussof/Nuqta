/** The privacy policy page on the developer's own domain (Arabic and English). Google and Play link here. */
export const PRIVACY_POLICY_URL = 'https://bahaa.qzz.io/nuqta/privacy/';

/** One block of the policy: a paragraph, a bulleted list, or a table (the Google permissions). */
export type PolicyBlock =
  | { kind: 'p'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] };

export interface PrivacyPolicy {
  title: string;
  effective: string;
  intro: PolicyBlock[];
  sections: { heading: string; blocks: PolicyBlock[] }[];
}

export type PolicySpan = { text: string; url?: string };

/** Splits `[text](url)` links out of a policy string. */
export function policySpans(text: string): PolicySpan[] {
  const spans: PolicySpan[] = [];
  let last = 0;
  for (const m of text.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    if (m.index > last) spans.push({ text: text.slice(last, m.index) });
    spans.push({ text: m[1], url: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) spans.push({ text: text.slice(last) });
  return spans;
}
