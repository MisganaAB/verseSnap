'use strict';

const prisma = require('../../config/database');
const ApiError = require('../../utils/ApiError');

const byProviderId = (provider, providerUserId) => ({
  provider_providerUserId: { provider, providerUserId },
});

// Find the user for an external identity, or create User + AuthAccount + UserSettings.
// Never auto-links by email: an existing user with the same email is NOT merged
// (prevents account takeover); the new user simply gets no email.
async function findOrCreateUser({
  provider,
  providerUserId,
  displayName,
  avatarUrl,
  email,
  emailVerified,
  metadata,
}) {
  const existing = await prisma.authAccount.findUnique({
    where: byProviderId(provider, providerUserId),
    include: { user: true },
  });
  if (existing) return { user: existing.user, created: false };

  try {
    const user = await prisma.$transaction(async (tx) => {
      let safeEmail = null;
      if (email && emailVerified) {
        const normalized = email.toLowerCase();
        const taken = await tx.user.findUnique({ where: { email: normalized } });
        if (!taken) safeEmail = normalized;
      }
      return tx.user.create({
        data: {
          displayName: displayName || null,
          avatarUrl: avatarUrl || null,
          email: safeEmail,
          authAccounts: { create: { provider, providerUserId, metadata: metadata || undefined } },
          settings: { create: {} },
        },
      });
    });
    return { user, created: true };
  } catch (err) {
    if (err.code === 'P2002') {
      // Concurrent first-login race: the identity was created by another request.
      const raced = await prisma.authAccount.findUnique({
        where: byProviderId(provider, providerUserId),
        include: { user: true },
      });
      if (raced) return { user: raced.user, created: false };
    }
    throw err;
  }
}

// Attach a Google identity to an already-authenticated user.
async function linkGoogleAccount(userId, { providerUserId, metadata }) {
  const owner = await prisma.authAccount.findUnique({
    where: byProviderId('GOOGLE', providerUserId),
  });
  if (owner) {
    if (owner.userId === userId) return { linked: false };
    throw new ApiError(
      409,
      'This Google account is already linked to another user',
      'IDENTITY_CONFLICT'
    );
  }
  const mine = await prisma.authAccount.findUnique({
    where: { userId_provider: { userId, provider: 'GOOGLE' } },
  });
  if (mine) {
    throw new ApiError(
      409,
      'A different Google account is already linked to this user',
      'PROVIDER_ALREADY_LINKED'
    );
  }
  try {
    await prisma.authAccount.create({
      data: { userId, provider: 'GOOGLE', providerUserId, metadata: metadata || undefined },
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new ApiError(409, 'Identity conflict while linking Google account', 'IDENTITY_CONFLICT');
    }
    throw err;
  }
  return { linked: true };
}

module.exports = { findOrCreateUser, linkGoogleAccount };
