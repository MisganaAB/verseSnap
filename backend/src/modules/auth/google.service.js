'use strict';

const { OAuth2Client } = require('google-auth-library');
const cfg = require('../../config/auth');
const ApiError = require('../../utils/ApiError');
const { safeEqual } = require('../../utils/crypto');

const client = () =>
  new OAuth2Client(cfg.google.clientId, cfg.google.clientSecret, cfg.google.redirectUri);

function buildAuthUrl({ state, nonce }) {
  const params = new URLSearchParams({
    client_id: cfg.google.clientId,
    redirect_uri: cfg.google.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

// Exchanges the code, verifies the ID token (signature, issuer, audience, expiry)
// and checks the nonce. Returns the normalized profile.
async function verifyCallback({ code, expectedNonce }) {
  const c = client();
  let idToken;
  try {
    const { tokens } = await c.getToken(code);
    idToken = tokens.id_token;
    if (!idToken) throw new Error('missing id_token');
  } catch (err) {
    const responseData = err?.response?.data;
    console.error('[google] OAuth code exchange failed:', {
      status: err?.response?.status,
      code: responseData?.error || err?.code || 'UNKNOWN',
      description:
        typeof responseData?.error_description === 'string'
          ? responseData.error_description.slice(0, 250)
          : undefined,
    });
    throw new ApiError(400, 'Google authorization failed', 'GOOGLE_EXCHANGE_FAILED');
  }

  let payload;
  try {
    const ticket = await c.verifyIdToken({ idToken, audience: cfg.google.clientId });
    payload = ticket.getPayload();
  } catch {
    throw new ApiError(401, 'Invalid Google ID token', 'GOOGLE_INVALID_TOKEN');
  }

  if (!safeEqual(payload.nonce || '', expectedNonce || '')) {
    throw new ApiError(401, 'Google nonce mismatch', 'GOOGLE_NONCE_MISMATCH');
  }

  return {
    provider: 'GOOGLE',
    providerUserId: payload.sub,
    displayName: payload.name,
    avatarUrl: payload.picture,
    email: payload.email,
    emailVerified: payload.email_verified === true,
    metadata: { email: payload.email, emailVerified: payload.email_verified === true },
  };
}

module.exports = { buildAuthUrl, verifyCallback };
