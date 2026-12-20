const crypto = require('crypto');
const env = require('../config/env');
const prisma = require('../config/database');
const { sendMessage } = require('../services/telegram.service');

async function handleStart(message) {
  const telegramUser = message.from;
  const chatId = message.chat.id;

  if (!telegramUser?.id) {
    return;
  }

  const providerUserId = String(telegramUser.id);

  // Check whether this Telegram account already exists.
  let authAccount = await prisma.authAccount.findUnique({
    where: {
      provider_providerUserId: {
        provider: 'TELEGRAM',
        providerUserId,
      },
    },
    include: {
      user: true,
    },
  });

  let isNewUser = false;

  if (!authAccount) {
    const user = await prisma.$transaction(async (tx) => {
      // Create the user and Telegram account atomically.
      const newUser = await tx.user.create({
        data: {
          username: telegramUser.username || null,
          displayName:
            [telegramUser.first_name, telegramUser.last_name]
              .filter(Boolean)
              .join(' ') || null,
        },
      });

      await tx.authAccount.create({
        data: {
          userId: newUser.id,
          provider: 'TELEGRAM',
          providerUserId,
          metadata: {
            firstName: telegramUser.first_name || null,
            lastName: telegramUser.last_name || null,
            username: telegramUser.username || null,
          },
        },
      });

      return newUser;
    });

    authAccount = { user };
    isNewUser = true;
  }

  const displayName =
    authAccount.user.displayName ||
    telegramUser.first_name ||
    'there';

  const responseText = isNewUser
    ? `Welcome to VerseSnap, ${displayName}! Your account has been created successfully.`
    : `Welcome back, ${displayName}!`;

  await sendMessage(chatId, responseText);
}

async function handleTelegramWebhook(req, res) {
  try {
    const update = req.body;

    console.log('Telegram webhook received!');
    console.log(JSON.stringify(update, null, 2));

    if (update.message?.text?.startsWith('/start')) {
      await handleStart(update.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Telegram webhook processed',
    });
  } catch (error) {
    console.error('Telegram webhook error:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
}
function verifyTelegramSecret(req, res, next) {
  const secret = req.get('X-Telegram-Bot-Api-Secret-Token');

  if (!secret) {
    return res.status(401).json({
      success: false,
      message: 'Missing Telegram webhook secret',
    });
  }

  const received = Buffer.from(secret);
  const expected = Buffer.from(env.TELEGRAM_WEBHOOK_SECRET);

  if (
    received.length !== expected.length ||
    !crypto.timingSafeEqual(received, expected)
  ) {
    return res.status(401).json({
      success: false,
      message: 'Invalid Telegram webhook secret',
    });
  }

  next();
}


module.exports = {
  handleTelegramWebhook, verifyTelegramSecret
};
