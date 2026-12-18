-- OAuth authorization codes are stateless signed blobs; storing the hash of
-- the code that created a token makes a second redemption fail (unique).
-- Refresh rotation copies it to the new row, so it holds for the code's life.
alter table public.ai_tokens add column code_hash text unique
  check (code_hash is null or code_hash ~ '^[0-9a-f]{64}$');
