const express = require('express');
const router = express.Router();
const { authMiddleware, requireRole } = require('../middleware/deviceMiddleware');
const { listMyRules } = require('../controllers/penaltyController');

// A mentor (Teacher) or a tutor (Tutor) reads the rules of Mars they must keep.
router.get('/mine', authMiddleware, requireRole('Teacher', 'Tutor'), listMyRules);

module.exports = router;
