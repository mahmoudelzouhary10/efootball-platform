import { generateSync } from 'otplib';
import sharp from 'sharp';
import { expect } from 'vitest';
import { RoleService } from '../src/modules/access/role.service';
import { Harness, sessionCookie, tokenFromMail } from './harness';

export const API = '/api/v1';
export const PASSWORD = 'correct horse battery';

export interface Actor {
  username: string;
  cookie: string;
}

/** Registers and verifies an account; returns its session cookie. */
export async function verifiedUser(h: Harness, username: string): Promise<Actor> {
  const email = `${username}@example.com`;
  const res = await h.http
    .post(`${API}/auth/register`)
    .send({ email, username, password: PASSWORD });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const cookie = sessionCookie(res)!;
  const verify = await h.http
    .post(`${API}/auth/verify-email`)
    .send({ token: await tokenFromMail(h, email) });
  expect(verify.status).toBe(204);
  return { username, cookie };
}

let gameIdSeq = 0;

/** Verified account + player profile. */
export async function player(
  h: Harness,
  username: string,
  overrides: Record<string, unknown> = {},
): Promise<Actor> {
  const actor = await verifiedUser(h, username);
  gameIdSeq += 1;
  const res = await h.http
    .post(`${API}/me/player-profile`)
    .set('Cookie', actor.cookie)
    .send({
      gameId: `GID-${String(gameIdSeq).padStart(6, '0')}`,
      displayName: `Player ${username}`.slice(0, 24),
      countryCode: 'EG',
      ...overrides,
    });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return actor;
}

/**
 * A staff account ready for privileged requests: role granted directly (the server-side path;
 * the API flow with its delays is tested in governance.int.test.ts), then two-step verification
 * turned on through the API, which also verifies this session. Staff cannot act without it.
 */
export async function staff(
  h: Harness,
  username: string,
  role: 'owner' | 'admin' | 'moderator',
): Promise<MfaActor> {
  const actor = await verifiedUser(h, username);
  if (role === 'owner') await h.app.get(RoleService).bootstrapOwner(username);
  else await h.app.get(RoleService).grant(username, role, null);
  return enableMfa(h, actor);
}

export const owner = (h: Harness, username = 'site_owner') => staff(h, username, 'owner');
export const admin = (h: Harness, username = 'site_admin') => staff(h, username, 'admin');
export const moderator = (h: Harness, username = 'site_mod') => staff(h, username, 'moderator');

/** A real PNG generated in memory (so uploads go through the actual decoder). */
export async function pngBuffer(width = 300, height = 300): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 30, g: 200, b: 90 } },
  })
    .png()
    .toBuffer();
}

export async function upload(
  h: Harness,
  actor: Actor,
  kind: 'clan_logo' | 'avatar',
): Promise<string> {
  const res = await h.http
    .post(`${API}/media/images?kind=${kind}`)
    .set('Cookie', actor.cookie)
    .attach('file', await pngBuffer(), { filename: 'logo.png', contentType: 'image/png' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}

let tagSeq = 0;

/** Submits a clan application and returns its id plus the tag used. */
export async function applyForClan(
  h: Harness,
  actor: Actor,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; tag: string }> {
  tagSeq += 1;
  const tag = `C${tagSeq}`.padEnd(3, 'X').slice(0, 5);
  const logoMediaId = await upload(h, actor, 'clan_logo');
  const res = await h.http
    .post(`${API}/clan-applications`)
    .set('Cookie', actor.cookie)
    .send({
      name: `Clan ${tag}`,
      tag,
      logoMediaId,
      description: 'A competitive eFootball clan for serious players.',
      contactUrl: 'https://discord.gg/example',
      ...overrides,
    });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return {
    id: res.body.id as string,
    tag: (overrides.tag as string | undefined)?.toUpperCase() ?? tag,
  };
}

/** Full path to an active clan led by `leader`. */
export async function approvedClan(
  h: Harness,
  leader: Actor,
  reviewer: Actor,
  overrides = {},
): Promise<string> {
  const app = await applyForClan(h, leader, overrides);
  const res = await h.http
    .post(`${API}/admin/clan-applications/${app.id}/approve`)
    .set('Cookie', reviewer.cookie);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return app.tag;
}

/** Leader invites, player accepts. */
export async function addMember(
  h: Harness,
  tag: string,
  leader: Actor,
  member: Actor,
): Promise<void> {
  const inv = await h.http
    .post(`${API}/clans/${tag}/invitations`)
    .set('Cookie', leader.cookie)
    .send({ username: member.username });
  expect(inv.status, JSON.stringify(inv.body)).toBe(204);
  const mine = await h.http.get(`${API}/me/clan`).set('Cookie', member.cookie);
  const invitation = mine.body.invitations.find(
    (i: { clan: { tag: string } }) => i.clan.tag === tag,
  );
  const acc = await h.http
    .post(`${API}/clan-invitations/${invitation.id}/accept`)
    .set('Cookie', member.cookie);
  expect(acc.status, JSON.stringify(acc.body)).toBe(204);
}

/** Current authenticator code for a secret, at the harness clock. */
export function totpAt(h: Harness, secret: string): string {
  return generateSync({ secret, epoch: Math.floor(h.clock.now().getTime() / 1000) });
}

/**
 * The next code: moves the clock to the next 30-second step first, because a code is accepted
 * only once per step (replay protection).
 */
export function nextTotp(h: Harness, secret: string): string {
  h.clock.advance(30_000);
  return totpAt(h, secret);
}

export interface MfaActor extends Actor {
  secret: string;
  recoveryCodes: string[];
}

/** Turns on two-step verification for an actor, through the API. Keeps the same session. */
export async function enableMfa(h: Harness, actor: Actor): Promise<MfaActor> {
  const enroll = await h.http.post(`${API}/auth/mfa/enroll`).set('Cookie', actor.cookie);
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200);
  const secret = enroll.body.secret as string;
  const confirm = await h.http
    .post(`${API}/auth/mfa/enroll/confirm`)
    .set('Cookie', actor.cookie)
    .send({ code: nextTotp(h, secret) });
  expect(confirm.status, JSON.stringify(confirm.body)).toBe(200);
  return { ...actor, secret, recoveryCodes: confirm.body.recoveryCodes as string[] };
}

/** Password, then code. Returns the new session cookie. */
export async function signInWithCode(
  h: Harness,
  username: string,
  code: string,
  userAgent = 'TestAgent/1.0',
): Promise<string> {
  const first = await h.http
    .post(`${API}/auth/login`)
    .set('User-Agent', userAgent)
    .send({ identifier: username, password: PASSWORD });
  expect(first.status, JSON.stringify(first.body)).toBe(200);
  expect(first.body.mfaRequired).toBe(true);
  const second = await h.http
    .post(`${API}/auth/login/mfa`)
    .set('User-Agent', userAgent)
    .send({ challengeToken: first.body.challengeToken, code });
  expect(second.status, JSON.stringify(second.body)).toBe(200);
  return sessionCookie(second)!;
}
