'use strict';
// Requires a migrated test database. Run: DATABASE_URL=... node --test tests/
const { test, before, after } = require('node:test');
const assert = require('node:assert');

const enabled = !!process.env.DATABASE_URL;
const opts = { skip: !enabled && 'DATABASE_URL not set' };

let prisma, sessions, identity, cfg;
const tag = `t${Date.now()}`;

before(() => {
  if (!enabled) return;
  prisma = require('../src/config/database');
  sessions = require('../src/modules/auth/session.service');
  identity = require('../src/modules/auth/identity.service');
  cfg = require('../src/config/auth');
});

after(async () => {
  if (!enabled) return;
  await prisma.user.deleteMany({
    where: { authAccounts: { some: { providerUserId: { startsWith: tag } } } },
  });
  await prisma.$disconnect();
});

const mkReq = (cookies = {}) => ({ cookies, ip: '127.0.0.1', get: () => 'test-agent' });
const mkRes = () => {
  const r = { cookies: {}, cleared: [] };
  r.cookie = (n, v) => {
    r.cookies[n] = v;
  };
  r.clearCookie = (n) => {
    r.cleared.push(n);
  };
  return r;
};

test('session invalidation: logout, regeneration, expiry', opts, async () => {
  const { user } = await identity.findOrCreateUser({
    provider: 'TELEGRAM',
    providerUserId: `${tag}-s1`,
  });

  const res1 = mkRes();
  await sessions.createSession(mkReq(), res1, user.id);
  const t1 = res1.cookies[cfg.SESSION_COOKIE];
  assert.ok(await sessions.resolveSession(t1));

  // Regeneration: logging in again with the old cookie kills the old token.
  const res2 = mkRes();
  await sessions.createSession(mkReq({ [cfg.SESSION_COOKIE]: t1 }), res2, user.id);
  const t2 = res2.cookies[cfg.SESSION_COOKIE];
  assert.notStrictEqual(t1, t2);
  assert.strictEqual(await sessions.resolveSession(t1), null);
  assert.ok(await sessions.resolveSession(t2));

  // Logout invalidates.
  await sessions.destroySession(mkReq({ [cfg.SESSION_COOKIE]: t2 }), mkRes());
  assert.strictEqual(await sessions.resolveSession(t2), null);

  // Expired sessions are rejected.
  const res3 = mkRes();
  await sessions.createSession(mkReq(), res3, user.id);
  const t3 = res3.cookies[cfg.SESSION_COOKIE];
  await prisma.session.updateMany({
    where: { userId: user.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.strictEqual(await sessions.resolveSession(t3), null);
});

test('duplicate identities: same provider id resolves to one user', opts, async () => {
  const p = {
    provider: 'GOOGLE',
    providerUserId: `${tag}-g1`,
    email: `${tag}@example.com`,
    emailVerified: true,
  };
  const a = await identity.findOrCreateUser(p);
  const b = await identity.findOrCreateUser(p);
  assert.strictEqual(a.created, true);
  assert.strictEqual(b.created, false);
  assert.strictEqual(a.user.id, b.user.id);
});

test('duplicate identities: no auto-link by email', opts, async () => {
  const email = `${tag}-dup@example.com`;
  const a = await identity.findOrCreateUser({
    provider: 'GOOGLE',
    providerUserId: `${tag}-g2`,
    email,
    emailVerified: true,
  });
  const b = await identity.findOrCreateUser({
    provider: 'GOOGLE',
    providerUserId: `${tag}-g3`,
    email,
    emailVerified: true,
  });
  assert.notStrictEqual(a.user.id, b.user.id);
  assert.strictEqual(b.user.email, null);
});

test('linking: both providers share one userId; conflicts rejected', opts, async () => {
  const tg = await identity.findOrCreateUser({
    provider: 'TELEGRAM',
    providerUserId: `${tag}-tg4`,
  });
  const r = await identity.linkGoogleAccount(tg.user.id, { providerUserId: `${tag}-g4` });
  assert.strictEqual(r.linked, true);
  const g = await identity.findOrCreateUser({
    provider: 'GOOGLE',
    providerUserId: `${tag}-g4`,
  });
  assert.strictEqual(g.user.id, tg.user.id);

  const other = await identity.findOrCreateUser({
    provider: 'TELEGRAM',
    providerUserId: `${tag}-tg5`,
  });
  await assert.rejects(
    identity.linkGoogleAccount(other.user.id, { providerUserId: `${tag}-g4` }),
    { statusCode: 409 }
  );
  await assert.rejects(
    identity.linkGoogleAccount(tg.user.id, { providerUserId: `${tag}-g6` }),
    { statusCode: 409 }
  );
});
