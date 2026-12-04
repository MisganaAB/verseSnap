'use strict';

const cfg = require('../../config/auth');
const { findOrCreateUser } = require('./identity.service');

async function sendMessage(chatId, text) {
  const res = await fetch(`https://api.telegram.org/bot${cfg.telegram.botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!res.ok) throw new Error(`Telegram sendMessage failed: ${res.status}`);
}

// Handles `/start`: find or create the user by Telegram ID.
async function handleUpdate(update) {
  const msg = update.message;
  if (!msg || !msg.from || msg.from.is_bot || !msg.chat || msg.chat.type !== 'private') return;
  if (!/^\/start(@\w+)?(\s|$)/.test(msg.text || '')) return;

  const from = msg.from;
  const { user, created } = await findOrCreateUser({
    provider: 'TELEGRAM',
    providerUserId: String(from.id),
    displayName: [from.first_name, from.last_name].filter(Boolean).join(' '),
    metadata: {
      username: from.username,
      firstName: from.first_name,
      lastName: from.last_name,
      languageCode: from.language_code,
    },
  });

  const name = user.displayName || 'friend';
  await sendMessage(
    msg.chat.id,
    created
      ? `Welcome to VerseSnap, ${name}! Your account is ready.`
      : `Welcome back to VerseSnap, ${name}!`
  );
}

module.exports = { handleUpdate };
