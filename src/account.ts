// What the setup form's sign-in fields mean, given what is saved already.
import type { Account } from './settings';

export type AccountPlan =
  | { type: 'sign-in'; username: string; password: string }
  | { type: 'keep'; account: Account }
  | { type: 'none' }
  | { type: 'error'; message: string };

export function accountPlan(
  form: { username: string; password: string },
  serverUrl: string,
  saved: { serverUrl: string; account?: Account } | null,
): AccountPlan {
  const username = form.username.trim();
  if (form.password) {
    return username
      ? { type: 'sign-in', username, password: form.password }
      : { type: 'error', message: 'Enter your Music Assistant username' };
  }
  if (!username) return { type: 'none' };
  const account = saved?.account;
  if (account && account.username === username && sameHost(saved.serverUrl, serverUrl)) {
    return { type: 'keep', account };
  }
  return { type: 'error', message: `Enter the password for ${username}` };
}

function sameHost(a: string, b: string): boolean {
  try {
    return new URL(a).hostname === new URL(b).hostname;
  } catch {
    return false;
  }
}
