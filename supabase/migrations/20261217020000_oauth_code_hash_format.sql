-- server/signed.mjs sha256() is base64url (43 chars), not hex.
alter table public.ai_tokens drop constraint ai_tokens_code_hash_check;
alter table public.ai_tokens add constraint ai_tokens_code_hash_check
  check (code_hash is null or code_hash ~ '^[A-Za-z0-9_-]{43}$');
