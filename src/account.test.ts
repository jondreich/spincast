import { describe, expect, it } from 'vitest';
import { accountPlan } from './account';

const signedIn = { serverUrl: 'ws://h:8927/sendspin', account: { username: 'jo', token: 'tok' } };

describe('accountPlan', () => {
  it('signs in when a password is typed', () => {
    expect(accountPlan({ username: ' jo ', password: 'pw' }, 'ws://h:8927/sendspin', null))
      .toEqual({ type: 'sign-in', username: 'jo', password: 'pw' });
  });

  it('keeps the saved sign-in when the username is unchanged and no password is typed', () => {
    expect(accountPlan({ username: 'jo', password: '' }, 'ws://h:8927/sendspin', signedIn))
      .toEqual({ type: 'keep', account: signedIn.account });
  });

  it('signs out when the username is cleared', () => {
    expect(accountPlan({ username: '', password: '' }, 'ws://h:8927/sendspin', signedIn)).toEqual({ type: 'none' });
  });

  it('asks for the password for a new username, or a different server', () => {
    expect(accountPlan({ username: 'sam', password: '' }, 'ws://h:8927/sendspin', signedIn))
      .toEqual({ type: 'error', message: 'Enter the password for sam' });
    expect(accountPlan({ username: 'jo', password: '' }, 'ws://other:8927/sendspin', signedIn))
      .toEqual({ type: 'error', message: 'Enter the password for jo' });
  });

  it('needs a username with a password', () => {
    expect(accountPlan({ username: '', password: 'pw' }, 'ws://h:8927/sendspin', null))
      .toEqual({ type: 'error', message: 'Enter your Music Assistant username' });
  });
});
