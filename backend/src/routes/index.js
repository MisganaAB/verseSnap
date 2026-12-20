const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('../modules/auth/auth.routes');

const router = express.Router();

// Health check route
router.use('/health', healthRoutes);

// Auth routes (Google OAuth, Telegram webhook, session management)
router.use('/auth', authRoutes);

// Future module routes will be mounted here:
// router.use('/verses', verseRoutes);
// router.use('/streaks', streakRoutes);
// router.use('/admin', adminRoutes);

module.exports = router;
