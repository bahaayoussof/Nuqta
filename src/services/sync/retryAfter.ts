// postgrest-js results carry no response headers, so the fetch wrapper (supabaseClient, T015)
// notes a 429's `Retry-After` here and `remote` takes it for that response.
let pendingMs: number | undefined;

/** `Retry-After` as delta-seconds or an HTTP date; unparseable values are ignored. */
export function noteRetryAfter(header: string | null): void {
  if (header === null) return;
  const seconds = Number(header);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
  pendingMs = Number.isFinite(ms) && ms > 0 ? ms : undefined;
}

export function takeRetryAfterMs(): number | undefined {
  const ms = pendingMs;
  pendingMs = undefined;
  return ms;
}
