// Trusted account deletion (T074; FR-013–FR-017, research.md §Account deletion architecture).
// The caller is identified only by the JWT it sends; the service-role key is read from the
// function's environment and never leaves the server. Deleting the `auth.users` row is the single
// operation: `profiles` (and every owned table, which references it) cascades from it in the same
// database transaction, so the deletion either happens completely or not at all.
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    return json(401, { error: 'unauthorized' });
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // Validates the JWT with the auth server; the anon key alone (no user) is rejected here too.
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) {
    return json(401, { error: 'unauthorized' });
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) {
    console.error('delete-account failed', deleteError.status, deleteError.code);
    return json(500, { error: 'delete_failed' });
  }

  return json(200, { deleted: true });
});
