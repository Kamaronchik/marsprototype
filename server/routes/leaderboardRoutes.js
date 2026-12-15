const express = require('express');
const router = express.Router();
const { authMiddleware, requireRole } = require('../middleware/deviceMiddleware');
const { getMyLeaderboard, getLeaderboard } = require('../controllers/leaderboardController');

// Ranking of students by XP (lessons attended, battles won, marks).
router.use(authMiddleware);

router.get('/mine', requireRole('Student'), getMyLeaderboard);
router.get('/', requireRole('Teacher', 'Admin', 'AcademicManager'), getLeaderboard);

module.exports = router;
