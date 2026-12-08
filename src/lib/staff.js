// Staff log in with a username; Firebase Auth needs an email, so each username
// maps to an address on the project's auth domain. No mail is ever sent there.
// The live Firebase-only site uses the same mapping, so accounts are shared.
// Shared by the browser, api/* and the MCP server.
export const STAFF_EMAIL_DOMAIN = "imtwebsite-ddf59.firebaseapp.com";
export const USERNAME_RE = /^[a-z0-9._-]+$/;
export const ADMIN_BASE_PATH = "/dapurnyaimt";

export const staffEmail = (username) =>
  `${String(username).trim().toLowerCase()}@${STAFF_EMAIL_DOMAIN}`;
