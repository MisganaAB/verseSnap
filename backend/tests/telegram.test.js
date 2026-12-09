
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/versesnap_test?schema=public';

process.env.PORT = '5001';
process.env.NODE_ENV = 'test';
process.env.TELEGRAM_BOT_TOKEN =
  process.env.TELEGRAM_BOT_TOKEN || 'test-token';
process.env.TELEGRAM_WEBHOOK_SECRET =
  process.env.TELEGRAM_WEBHOOK_SECRET || 'test-webhook-secret';

const app = require('../src/app');

describe('Telegram Webhook API Tests', () => {
  let server;
  let baseUrl;

  before((_, done) => {
    server = http.createServer(app);

    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => {
    server.close(done);
  });

  test('POST /api/v1/telegram/webhook rejects missing secret', async () => {
    const res = await fetch(`${baseUrl}/api/v1/telegram/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ update_id: 1 }),
    });

    assert.equal(res.status, 401);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.message, 'Missing Telegram webhook secret');
  });

  test('POST /api/v1/telegram/webhook rejects invalid secret', async () => {
    const res = await fetch(`${baseUrl}/api/v1/telegram/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Bot-Api-Secret-Token': 'wrong-secret',
      },
      body: JSON.stringify({ update_id: 1 }),
    });

    assert.equal(res.status, 401);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.message, 'Invalid Telegram webhook secret');
  });

  test('GET /api/v1/telegram/webhook returns 404', async () => {
    const res = await fetch(`${baseUrl}/api/v1/telegram/webhook`);

    assert.equal(res.status, 404);
  });
});
