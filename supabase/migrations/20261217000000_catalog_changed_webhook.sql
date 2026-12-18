-- After any change to the public catalog (categories, vehicles, settings),
-- call api/catalog-changed.js, which bumps signals/catalog in Firestore so
-- open websites and signage TVs fetch the new version. Covers every write
-- path: the panel (browser -> Supabase), the MCP tools, and scripts.
--
-- The URL and secret live in Vault, not in this file. Until both exist the
-- trigger does nothing. Set them once (secret = CATALOG_WEBHOOK_SECRET in
-- Vercel):
--   select vault.create_secret('https://www.imtindonesia.com/api/catalog-changed', 'catalog_webhook_url');
--   select vault.create_secret('<secret>', 'catalog_webhook_secret');

create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.notify_catalog_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hook_url text;
  hook_secret text;
begin
  select decrypted_secret into hook_url
    from vault.decrypted_secrets where name = 'catalog_webhook_url';
  select decrypted_secret into hook_secret
    from vault.decrypted_secrets where name = 'catalog_webhook_secret';
  if hook_url is null or hook_secret is null then
    return null;
  end if;
  -- pg_net queues the request and sends it after commit; the write never
  -- waits for it or fails because of it.
  perform net.http_post(
    url := hook_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || hook_secret
    ),
    body := jsonb_build_object('table', tg_table_name, 'op', tg_op)
  );
  return null;
end;
$$;

revoke all on function private.notify_catalog_changed() from public, anon, authenticated;

-- Per statement, so a bulk change sends one request, not one per row.
create trigger catalog_changed
  after insert or update or delete on public.categories
  for each statement execute function private.notify_catalog_changed();

create trigger catalog_changed
  after insert or update or delete on public.vehicles
  for each statement execute function private.notify_catalog_changed();

create trigger catalog_changed
  after insert or update or delete on public.settings
  for each statement execute function private.notify_catalog_changed();
