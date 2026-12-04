'use strict';

const ApiError = require('../utils/ApiError');
const cfg = require('../config/auth');
const { resolveSession } = require('../modules/auth/session.service');

async function authenticate(req, _res, next) {
  const session = await resolveSession(req.cookies && req.cookies[cfg.SESSION_COOKIE]);
  if (!session) throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
  if (session.user.status !== 'ACTIVE') {
    throw new ApiError(403, 'Account is not active', 'ACCOUNT_INACTIVE');
  }
  req.authSession = session;
  req.user = session.user;
  next();
}

module.exports = { authenticate };
