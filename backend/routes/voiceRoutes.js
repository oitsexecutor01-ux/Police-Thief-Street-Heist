const express = require('express');
const {
  getVoiceToken,
  getVoiceParticipants,
} = require('../controllers/voiceController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post('/:roomCode/token', getVoiceToken);
router.get('/:roomCode/participants', getVoiceParticipants);

module.exports = router;
