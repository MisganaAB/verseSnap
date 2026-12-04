'use strict';

const { z } = require('zod');
const prisma = require('../../config/database');
const cfg = require('../../config/auth');
const ApiError = require('../../utils/ApiError');
const { sendSuccess } = require('../../utils/response');
const { randomToken, safeEqual } = require('../../utils/crypto');
const google = require('./google.service');
const identity = require('./identity.service');
const sessions = require('./session.service');
const telegram = require('./telegram.service');

const callbackQuery = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().optional(),
});

// mode: 'login' | 'link'
const googleStart = (mode) => (_req, res) => {
  const state = randomToken();
  const nonce = randomToken();
  res.cookie(cfg.OAUTH_COOKIE, JSON.stringify({ state, nonce, mode }), {
    ...cfg.cookieBase,
    maxAge: cfg.OAUTH_TTL_MS,
  });
  res.redirect(google.buildAuthUrl({ state, nonce }));
};

async function googleCallback(req, res) {
  const raw = req.cookies && req.cookies[cfg.OAUTH_COOKIE];
  res.clearCookie(cfg.OAUTH_COOKIE, cfg.cookieBase);

  const q = callbackQuery.safeParse(req.query);
  if (!q.success || q.data.error || !q.data.code || !q.data.state) {
    throw new ApiError(400, 'Google sign-in was cancelled or invalid', 'GOOGLE_CALLBACK_INVALID');
  }

  let stored;
  try {
    stored = JSON.parse(raw);
  } catch {
    stored = null;
  }
  if (!stored || !safeEqual(stored.state, q.data.state)) {
    throw new ApiError(400, 'Invalid OAuth state', 'GOOGLE_STATE_MISMATCH');
  }

  const profile = await google.verifyCallback({ code: q.data.code, expectedNonce: stored.nonce });

  if (stored.mode === 'link') {
    const current = await sessions.resolveSession(req.cookies[cfg.SESSION_COOKIE]);
    if (!current) throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
    await identity.linkGoogleAccount(current.userId, profile);
    await sessions.createSession(req, res, current.userId);
    return res.redirect(`${cfg.frontendUrl}/?linked=google`);
  }

  const { user } = await identity.findOrCreateUser(profile);
  if (user.status !== 'ACTIVE') {
    throw new ApiError(403, 'Account is not active', 'ACCOUNT_INACTIVE');
  }
  await sessions.createSession(req, res, user.id);
  res.redirect(cfg.frontendUrl);
}

async function me(req, res) {
  const accounts = await prisma.authAccount.findMany({
    where: { userId: req.user.id },
    select: { provider: true },
  });
  const u = req.user;
  return sendSuccess(
    res,
    {
      id: u.id,
      role: u.role,
      status: u.status,
      username: u.username,
      displayName: u.displayName,
      email: u.email,
      avatarUrl: u.avatarUrl,
      providers: accounts.map((a) => a.provider),
    },
    'User retrieved successfully'
  );
}

async function logout(req, res) {
  await sessions.destroySession(req, res);
  return sendSuccess(res, null, 'Logged out successfully');
}

const updateSchema = z.object({ update_id: z.number() }).passthrough();

async function telegramWebhook(req, res) {
  const secret = req.get('x-telegram-bot-api-secret-token');
  if (!safeEqual(secret, cfg.telegram.webhookSecret)) {
    throw new ApiError(401, 'Invalid webhook secret', 'TELEGRAM_BAD_SECRET');
  }
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(400, 'Invalid Telegram update', 'TELEGRAM_BAD_UPDATE');
  }

  try {
    await telegram.handleUpdate(parsed.data);
  } catch (err) {
    // Always acknowledge so Telegram does not retry the same update indefinitely.
    console.error('[telegram] update handling failed:', err.message);
  }
  return sendSuccess(res, null, 'Update processed');
}

module.exports = { googleStart, googleCallback, me, logout, telegramWebhook };
