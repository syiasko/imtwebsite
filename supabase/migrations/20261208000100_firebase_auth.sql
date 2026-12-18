-- Staff now sign in with Firebase Auth (project imtwebsite-ddf59) and Supabase
-- accepts those ID tokens through Third-Party Auth. Firebase uids are text,
-- not auth.users uuids, so profiles/ai_tokens key on the token's "sub".
--
-- Firebase signs ID tokens for every project with the same Google keys, so a
-- token from someone else's Firebase project also verifies. firebase_uid()
-- only trusts tokens issued for our project; every staff check goes through it.
-- After applying, run scripts/move-staff-to-firebase-auth.mjs.

create function public.firebase_uid() returns text
language sql stable set search_path = '' as $$
  select case
    when auth.jwt() ->> 'iss' = 'https://securetoken.google.com/imtwebsite-ddf59'
      and auth.jwt() ->> 'aud' = 'imtwebsite-ddf59'
    then auth.jwt() ->> 'sub'
  end
$$;

-- Policies that compare against the old uuid columns must go before the
-- column types can change; they are recreated below.
drop policy "profiles: admins read all, users read self" on public.profiles;
drop policy "ai_tokens: owner or admin reads" on public.ai_tokens;
drop policy "ai_tokens: staff create own" on public.ai_tokens;
drop policy "ai_tokens: owner or admin revokes" on public.ai_tokens;

alter table public.ai_tokens drop constraint ai_tokens_user_id_fkey;
alter table public.profiles drop constraint profiles_id_fkey;
alter table public.profiles alter column id type text;
alter table public.ai_tokens alter column user_id type text;
-- on update cascade lets the move script re-key a profile to its Firebase uid.
alter table public.ai_tokens add constraint ai_tokens_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade on update cascade;

create or replace function public.current_staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = public.firebase_uid()
$$;

create policy "profiles: admins read all, users read self" on public.profiles
  for select to authenticated using (public.is_admin() or id = public.firebase_uid());

create policy "ai_tokens: owner or admin reads" on public.ai_tokens
  for select to authenticated
  using (public.is_admin() or (public.is_staff() and user_id = public.firebase_uid()));
create policy "ai_tokens: staff create own" on public.ai_tokens
  for insert to authenticated with check (
    public.is_staff() and user_id = public.firebase_uid()
    and last_used_at is null and last_client = ''
  );
create policy "ai_tokens: owner or admin revokes" on public.ai_tokens
  for delete to authenticated
  using (public.is_admin() or (public.is_staff() and user_id = public.firebase_uid()));
