
const express = require('express');
const crypto = require('crypto');
const env = require('../config/env');
const { handleTelegramWebhook } = require('../controllers/telegram.controller');

const router = express.Router();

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

router.post('/webhook', verifyTelegramSecret, handleTelegramWebhook);

module.exports = router;
