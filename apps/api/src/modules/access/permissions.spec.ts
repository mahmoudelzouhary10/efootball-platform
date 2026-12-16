import { describe, expect, it } from 'vitest';
import { OWNER_ONLY, Permission, permissionsFor } from './permissions';

describe('permissionsFor', () => {
  it('gives no permissions to a user without roles', () => {
    expect(permissionsFor([]).size).toBe(0);
  });

  it('gives the owner every permission', () => {
    expect(permissionsFor(['owner'])).toEqual(new Set(Object.values(Permission)));
  });

  it('gives admins every permission except the owner-only ones', () => {
    const p = permissionsFor(['admin']);
    for (const perm of Object.values(Permission)) {
      expect(p.has(perm), perm).toBe(!OWNER_ONLY.includes(perm));
    }
    expect(p.has(Permission.ADMIN_ROLE_MANAGE)).toBe(false);
  });

  it('does not let moderators grant roles or read the audit log', () => {
    const p = permissionsFor(['moderator']);
    expect(p.has(Permission.CLAN_APPLICATION_REVIEW)).toBe(true);
    expect(p.has(Permission.ROLE_GRANT)).toBe(false);
    expect(p.has(Permission.AUDIT_LOG_READ)).toBe(false);
    expect(p.has(Permission.STAFF_READ)).toBe(false);
  });
});
