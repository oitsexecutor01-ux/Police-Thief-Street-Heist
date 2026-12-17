const express = require('express');
const {
  createRoom,
  joinRoom,
  leaveRoom,
  getMyRooms,
  getPublicRooms,
  getRoomByCode,
  updateRoomSettings,
  updatePlayerTeam,
  assignInitialLeaderHandler,
  randomizeTeams,
  validateGameReady,
} = require('../controllers/roomController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post('/', createRoom);
router.post('/join', joinRoom);
router.get('/my-rooms', getMyRooms);
router.get('/public', getPublicRooms);
router.get('/:roomCode', getRoomByCode);
router.post('/:roomCode/leave', leaveRoom);
router.patch('/:roomCode/settings', updateRoomSettings);
router.patch('/:roomCode/team', updatePlayerTeam);
router.post('/:roomCode/leader', assignInitialLeaderHandler);
router.post('/:roomCode/randomize-teams', randomizeTeams);
router.post('/:roomCode/ready', validateGameReady);

module.exports = router;
