const express = require('express');
const {
  startGameSession,
  getGameState,
  getPoliceTracking,
  updateGameStateHandler,
  devSimulatePhase,
} = require('../controllers/gameController');
const { captureThief } = require('../controllers/CaptureController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post('/:roomCode/start', startGameSession);
router.get('/:roomCode', getGameState);
router.get('/:roomCode/tracking', getPoliceTracking);
router.patch('/:roomCode/state', updateGameStateHandler);
router.post('/:roomCode/capture', captureThief);

if (process.env.NODE_ENV === 'development') {
  router.post('/:roomCode/dev-simulate', devSimulatePhase);
}

module.exports = router;
