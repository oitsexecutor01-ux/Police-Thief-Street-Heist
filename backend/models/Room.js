const mongoose = require('mongoose');

const roomPlayerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    username: {
      type: String,
      required: true,
      trim: true,
    },
    team: {
      type: String,
      enum: ['unassigned', 'police', 'thief'],
      default: 'unassigned',
    },
    connectionStatus: {
      type: String,
      enum: ['online', 'offline'],
      default: 'online',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const roomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Room name is required'],
      trim: true,
      minlength: [3, 'Room name must be at least 3 characters'],
      maxlength: [40, 'Room name cannot exceed 40 characters'],
      default: 'Tactical Lobby',
    },
    roomCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 6,
      maxlength: 6,
    },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    players: {
      type: [roomPlayerSchema],
      default: [],
    },
    policeTeam: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    thiefTeam: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    maxPlayers: {
      type: Number,
      required: true,
      min: [2, 'Minimum 2 players required'],
      max: [20, 'Maximum 20 players allowed'],
      default: 10,
    },
    policeMaxSize: {
      type: Number,
      min: [1, 'Police team must allow at least 1 player'],
      max: [19, 'Police team size cannot exceed 19'],
      default: 5,
    },
    thiefMaxSize: {
      type: Number,
      min: [1, 'Thief team must allow at least 1 player'],
      max: [19, 'Thief team size cannot exceed 19'],
      default: 5,
    },
    gameDuration: {
      type: Number,
      min: [5, 'Game duration must be at least 5 minutes'],
      max: [180, 'Game duration cannot exceed 180 minutes'],
      default: 20,
    },
    initialThiefLeaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    mapRadius: {
      type: Number,
      min: [1, 'Map radius must be at least 1 KM'],
      max: [25, 'Map radius cannot exceed 25 KM'],
      default: 5,
    },
    captureRadiusMeters: {
      type: Number,
      min: [10, 'Capture radius must be at least 10 meters'],
      max: [200, 'Capture radius cannot exceed 200 meters'],
      default: 100,
    },
    visibility: {
      type: String,
      enum: ['public', 'private'],
      default: 'public',
    },
    allowTeamSwitch: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ['waiting', 'ready', 'active', 'finished'],
      default: 'waiting',
    },
  },
  {
    timestamps: true,
  }
);

// Keep policeTeam and thiefTeam arrays synchronized with players
roomSchema.pre('save', function () {
  this.policeTeam = this.players
    .filter((p) => p.team === 'police')
    .map((p) => p.userId);
  this.thiefTeam = this.players
    .filter((p) => p.team === 'thief')
    .map((p) => p.userId);
});

module.exports = mongoose.model('Room', roomSchema);
