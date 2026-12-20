'use strict';

const express = require('express');
const cookieParser = require('cookie-parser');
const c = require('./auth.controller');
const { authenticate } = require('../../middleware/authenticate');

const router = express.Router();
router.use(cookieParser());

router.get('/google', c.googleStart('login'));
router.get('/google/link', authenticate, c.googleStart('link'));
router.get('/google/callback', c.googleCallback);
router.post('/telegram', c.telegramWebhook);
router.get('/me', authenticate, c.me);
router.post('/logout', c.logout);
router.post('/webhook', c.telegramWebhook);

module.exports = router;
