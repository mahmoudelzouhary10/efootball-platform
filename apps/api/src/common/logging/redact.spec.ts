import { describe, expect, it } from 'vitest';
import { REDACTED, scrub, scrubString } from './redact';

describe('log redaction', () => {
  it('redacts sensitive keys at any depth, whatever their spelling', () => {
    const out = scrub({
      password: 'hunter2hunter2',
      nested: { newPassword: 'x', session_token: 'abc', deeper: [{ recoveryCodes: ['a'] }] },
      Stream_Key: 'live_123',
      roomCode: '998877',
      totpSecret: 'JBSWY3DPEHPK3PXP',
      username: 'kept',
    }) as Record<string, any>;
    expect(out.password).toBe(REDACTED);
    expect(out.nested.newPassword).toBe(REDACTED);
    expect(out.nested.session_token).toBe(REDACTED);
    expect(out.nested.deeper[0].recoveryCodes).toBe(REDACTED);
    expect(out.Stream_Key).toBe(REDACTED);
    expect(out.roomCode).toBe(REDACTED);
    expect(out.totpSecret).toBe(REDACTED);
    expect(out.username).toBe('kept');
  });

  it('redacts key=value pairs inside free text and URLs', () => {
    expect(scrubString('/reset-password?token=abc123&x=1')).toBe(
      `/reset-password?token=${REDACTED}&x=1`,
    );
    expect(scrubString('code: 123456 accepted')).toBe(`code: ${REDACTED} accepted`);
    expect(scrubString('{"password":"pw"}')).toBe(`{"password":"${REDACTED}"}`);
    expect(scrubString('cookie=efp_session=zzz')).not.toContain('zzz');
    expect(scrubString('stream_key=live_abc')).toBe(`stream_key=${REDACTED}`);
  });

  it('keeps error messages and stacks, scrubbed', () => {
    const out = scrub(new Error('bad token=s3cr3t')) as { type: string; message: string };
    expect(out.type).toBe('Error');
    expect(out.message).toBe(`bad token=${REDACTED}`);
  });

  it('does not change ordinary values', () => {
    expect(scrub({ a: 1, b: true, c: null, d: 'hello world' })).toEqual({
      a: 1,
      b: true,
      c: null,
      d: 'hello world',
    });
  });
});
