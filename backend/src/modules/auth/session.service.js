'use strict';

const prisma = require('../../config/database');
const cfg = require('../../config/auth');
const { randomToken, sha256 } = require('../../utils/crypto');

async function resolveSession(token) {
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session;
}

async function destroyCurrentSession(req) {
  const token = req.cookies && req.cookies[cfg.SESSION_COOKIE];
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

// Session regeneration: any existing session on this request is destroyed
// and a brand-new token is issued. Call on every login and every link.
async function createSession(req, res, userId) {
  await destroyCurrentSession(req);
  const token = randomToken();
  await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + cfg.SESSION_TTL_MS),
      ipAddress: req.ip || null,
      userAgent: (req.get('user-agent') || '').slice(0, 255) || null,
    },
  });
  res.cookie(cfg.SESSION_COOKIE, token, { ...cfg.cookieBase, maxAge: cfg.SESSION_TTL_MS });
}

async function destroySession(req, res) {
  await destroyCurrentSession(req);
  res.clearCookie(cfg.SESSION_COOKIE, cfg.cookieBase);
}

async function destroyAllSessionsForUser(userId) {
  await prisma.session.deleteMany({ where: { userId } });
}

module.exports = { resolveSession, createSession, destroySession, destroyAllSessionsForUser };
