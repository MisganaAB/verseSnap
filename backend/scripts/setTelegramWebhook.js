'use strict';
// Usage: node scripts/setTelegramWebhook.js   (requires a public HTTPS PUBLIC_BACKEND_URL)
require('dotenv').config();

(async () => {
  const { TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, PUBLIC_BACKEND_URL } = process.env;
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_WEBHOOK_SECRET || !PUBLIC_BACKEND_URL) {
    throw new Error(
      'TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and PUBLIC_BACKEND_URL are required'
    );
  }
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: `${PUBLIC_BACKEND_URL}/api/v1/auth/telegram`,
      secret_token: TELEGRAM_WEBHOOK_SECRET,
      allowed_updates: ['message'],
    }),
  });
  console.log(await res.json());
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
