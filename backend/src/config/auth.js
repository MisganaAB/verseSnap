'use strict';

const isProd = process.env.NODE_ENV === 'production';

module.exports = {
  isProd,
  SESSION_COOKIE: 'vs_session',
  OAUTH_COOKIE: 'vs_oauth',
  SESSION_TTL_MS: 30 * 24 * 60 * 60 * 1000,
  OAUTH_TTL_MS: 10 * 60 * 1000,
  // Lax is required so the cookie survives the top-level redirect back from Google.
  cookieBase: { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/' },
  get frontendUrl() {
    return process.env.FRONTEND_URL || 'http://localhost:5173';
  },
  google: {
    get clientId() {
      return process.env.GOOGLE_CLIENT_ID;
    },
    get clientSecret() {
      return process.env.GOOGLE_CLIENT_SECRET;
    },
    get redirectUri() {
      return process.env.GOOGLE_REDIRECT_URI;
    },
  },
  telegram: {
    get botToken() {
      return process.env.TELEGRAM_BOT_TOKEN;
    },
    get webhookSecret() {
      return process.env.TELEGRAM_WEBHOOK_SECRET;
    },
  },
};
