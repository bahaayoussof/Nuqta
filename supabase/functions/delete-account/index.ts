// Trusted account deletion (T074; FR-013–FR-017, research.md §Account deletion architecture) with
// the ADR-025 deletion record (contracts/backend-api.md §B5). `delete` identifies the caller only by
// the JWT it sends; `status` needs no session and never reaches the deletion code. The service-role
// key is read from the function's environment and never leaves the server. Deleting the `auth.users`
// row is the single operation: `profiles` (and every owned table, which references it) cascades from
// it in the same database transaction, so the deletion either happens completely or not at all.
//
// Deployed with verify_jwt = false: `status` is called with the publishable key, which is not a JWT
// and would be refused at the gateway. `delete` validates its JWT with the auth server below.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256_HEX = /^[0-9a-f]{64}$/;
// Longer than any Edge Function can run (400 s): until then a `delete` attempt may still be
// running, so a set `user_id` does not yet prove the account survives.
const ATTEMPT_WINDOW_MS = 7 * 60 * 1000;
// Compared against when no row exists, so both `unknown` cases take the same path.
const NO_ROW_HASH = '0'.repeat(64);

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** Read-only: never writes, never deletes, returns no account data. */
async function deletionStatus(admin: SupabaseClient, requestId: string, secret: string) {
  const { data: row, error } = await admin
    .from('account_deletions')
    .select('user_id, verifier_hash, requested_at')
    .eq('request_id', requestId)
    .maybeSingle();
  if (error) {
    console.error('delete-account status read failed', error.code);
    return json(200, { status: 'unknown' });
  }

  const matches = timingSafeEqual(
    new TextEncoder().encode(createHash('sha256').update(secret).digest('hex')),
    new TextEncoder().encode(row?.verifier_hash ?? NO_ROW_HASH),
  );
  if (!row || !matches) return json(200, { status: 'unknown' });

  if (row.user_id === null) return json(200, { status: 'completed' });
  return json(200, {
    status:
      Date.now() - new Date(row.requested_at).getTime() < ATTEMPT_WINDOW_MS
        ? 'unknown'
        : 'not_completed',
  });
}

async function deleteCaller(
  admin: SupabaseClient,
  request: Request,
  requestId: string,
  verifier: string,
) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    return json(401, { error: 'unauthorized' });
  }

  // Validates the JWT with the auth server; the anon key alone (no user) is rejected here too.
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) {
    return json(401, { error: 'unauthorized' });
  }
  const userId = data.user.id;

  const { error: insertError } = await admin
    .from('account_deletions')
    .upsert(
      { request_id: requestId, user_id: userId, verifier_hash: verifier },
      { onConflict: 'request_id', ignoreDuplicates: true },
    );
  const { data: row, error: readError } = insertError
    ? { data: null, error: insertError }
    : await admin
        .from('account_deletions')
        .select('user_id, verifier_hash')
        .eq('request_id', requestId)
        .maybeSingle();
  if (readError || !row) {
    console.error('delete-account record failed', readError?.code);
    return json(500, { error: 'delete_failed' });
  }
  if (row.user_id !== userId || row.verifier_hash !== verifier) {
    return json(409, { error: 'conflict' });
  }

  // A retry opens a new attempt window (see ATTEMPT_WINDOW_MS).
  const { error: attemptError } = await admin
    .from('account_deletions')
    .update({ requested_at: new Date().toISOString() })
    .eq('request_id', requestId);
  if (attemptError) {
    console.error('delete-account record failed', attemptError.code);
    return json(500, { error: 'delete_failed' });
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    console.error('delete-account failed', deleteError.status, deleteError.code);
    return json(500, { error: 'delete_failed' });
  }

  // Display only: status derives from `user_id`, which the FK already set to null.
  const { error: completedError } = await admin
    .from('account_deletions')
    .update({ completed_at: new Date().toISOString() })
    .eq('request_id', requestId);
  if (completedError) console.error('delete-account completed_at failed', completedError.code);

  return json(200, { deleted: true });
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  const body = await request.json().catch(() => null);
  const requestId = body?.request_id;
  if (typeof requestId !== 'string' || !UUID.test(requestId)) {
    return json(400, { error: 'invalid_request' });
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  if (body.op === 'status' && typeof body.secret === 'string' && SHA256_HEX.test(body.secret)) {
    return deletionStatus(admin, requestId, body.secret);
  }
  if (body.op === 'delete' && typeof body.verifier === 'string' && SHA256_HEX.test(body.verifier)) {
    return deleteCaller(admin, request, requestId, body.verifier);
  }
  return json(400, { error: 'invalid_request' });
});
