-- Contact messages now arrive only through api/contact.js, which checks
-- BotID and inserts with the service role. Browsers can no longer insert
-- directly, so scripted spam can't fill the table using the public key.
drop policy "contact_messages: anyone submits a new message" on public.contact_messages;
revoke insert on public.contact_messages from anon, authenticated;
