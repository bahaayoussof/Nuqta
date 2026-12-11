-- Applied to the live project on 2026-12-11 as migration 0013_restrict_api_role_grants.
--
-- Defense in depth for the API roles (security audit, 2026-12-10). RLS already limits every row of
-- these tables to its owner; this removes table rights the app never uses, so a policy mistake
-- later cannot turn into a leak through them.
--
-- 1. `anon` (signed out) never reads or writes these tables: profiles are created and read only
--    with a session (authRepository.ensureProfile / fetchProfile), sync runs only with a session,
--    and the deletion status check calls the Edge Function, not a table.
-- 2. `authenticated` keeps SELECT / INSERT / UPDATE / DELETE (DELETE stays for profiles_delete_own).
--    TRUNCATE is dropped because it ignores RLS; REFERENCES and TRIGGER are never needed by a client.
-- 3. `public.rls_auto_enable()` is the event-trigger function behind `ensure_rls`. It is
--    SECURITY DEFINER and was executable through /rest/v1/rpc. Event triggers do not check EXECUTE
--    when they fire, so revoking it keeps the trigger working. Guarded because the function is
--    created by the platform, not by these migrations.

revoke all on table
  public.profiles,
  public.persons,
  public.occasions,
  public.transactions
from anon;

revoke truncate, references, trigger on table
  public.profiles,
  public.persons,
  public.occasions,
  public.transactions
from authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
