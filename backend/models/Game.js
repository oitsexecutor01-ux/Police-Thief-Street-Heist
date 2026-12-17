const mongoose = require('mongoose');

const playerStatusSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    username: {
      type: String,
      required: true,
    },
    team: {
      type: String,
      enum: ['police', 'thief'],
      required: true,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'CAUGHT', 'ESCAPED', 'DISCONNECTED'],
      default: 'ACTIVE',
    },
    caughtAt: { type: Date, default: null },
    caughtBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escapedAt: { type: Date, default: null },
  },
  { _id: false }
);

const playerScoreSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    username: { type: String, required: true },
    team: { type: String, enum: ['police', 'thief'], required: true },
    status: { type: String, required: true },
    points: { type: Number, default: 0 },
    breakdown: { type: String, default: '' },
  },
  { _id: false }
);

const gameSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      required: true,
      unique: true,
    },
    gameStartedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    gameEndsAt: {
      type: Date,
      required: true,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    totalDurationSeconds: {
      type: Number,
      default: 0,
    },
    currentPhase: {
      type: String,
      enum: ['HIDING', 'LEADER_TRACKING', 'EXPIRED'],
      default: 'HIDING',
    },
    visibilityPhase: {
      type: String,
      enum: ['hidden', 'leader_reveal'],
      default: 'hidden',
    },
    hidingDuration: {
      type: Number,
      default: 5 * 60 * 1000,
    },
    trackingInterval: {
      type: Number,
      default: 30 * 1000,
    },
    nextLeaderUpdateAt: {
      type: Date,
      default: null,
    },
    lastLeaderLocationUpdateAt: {
      type: Date,
      default: null,
    },
    lastLeaderBroadcastAt: {
      type: Date,
      default: null,
    },
    lastLeaderLocation: {
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
      accuracy: { type: Number, default: null },
      updatedAt: { type: Date, default: null },
    },
    oneMinuteWarningSent: {
      type: Boolean,
      default: false,
    },
    hidingCompletedSent: {
      type: Boolean,
      default: false,
    },
    pausedAt: {
      type: Date,
      default: null,
    },
    mapCenter: {
      latitude: {
        type: Number,
        required: true,
        min: -90,
        max: 90,
      },
      longitude: {
        type: Number,
        required: true,
        min: -180,
        max: 180,
      },
    },
    mapRadius: {
      type: Number,
      required: true,
      min: 1,
      max: 25,
      default: 5,
    },
    mapPois: {
      type: [
        {
          id: { type: String, required: true },
          type: {
            type: String,
            enum: [
              'bank',
              'petrol_bunk',
              'food_stall',
              'hospital',
              'police_station',
              'park',
              'police_boost',
            ],
            required: true,
          },
          name: { type: String, required: true },
          latitude: { type: Number, required: true },
          longitude: { type: Number, required: true },
          source: {
            type: String,
            enum: ['osm', 'random'],
            default: 'random',
          },
          cashAmount: { type: Number, default: 0 },
          robbed: { type: Boolean, default: false },
          robbedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
          },
          robbedByUsername: { type: String, default: null },
          robbedAt: { type: Date, default: null },
          collected: { type: Boolean, default: false },
          collectedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
          },
          collectedAt: { type: Date, default: null },
        },
      ],
      default: [],
    },
    policeBoostActiveUntil: {
      type: Date,
      default: null,
    },
    policeBoostActivatedBy: {
      type: String,
      default: null,
    },
    hospitalReviveUsed: {
      type: Boolean,
      default: false,
    },
    playerEffects: {
      type: [
        {
          userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          stealthUntil: { type: Date, default: null },
          radarBoostUntil: { type: Date, default: null },
          speedBoostUntil: { type: Date, default: null },
          safeZoneUntil: { type: Date, default: null },
        },
      ],
      default: [],
    },
    thiefBankCash: {
      type: Number,
      default: 0,
    },
    activeBankHeists: {
      type: [
        {
          poiId: { type: String, required: true },
          poiName: { type: String, required: true },
          thiefUserId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          thiefUsername: { type: String, required: true },
          startedAt: { type: Date, required: true },
          completesAt: { type: Date, required: true },
        },
      ],
      default: [],
    },
    captureRadiusMeters: {
      type: Number,
      required: true,
      min: 10,
      max: 200,
      default: 100,
    },
    thiefLeaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    playerStatuses: {
      type: [playerStatusSchema],
      default: [],
    },
    detectionStates: {
      type: [
        {
          policeUserId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          inDetectionZone: { type: Boolean, default: false },
          lastAlertAt: { type: Date, default: null },
          lastDistanceMeters: { type: Number, default: null },
        },
      ],
      default: [],
    },
    winnerTeam: {
      type: String,
      enum: ['police', 'thief', null],
      default: null,
    },
    captureDetails: {
      capturedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      capturedByUsername: { type: String, default: null },
      targetUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      targetUsername: { type: String, default: null },
      capturedAt: { type: Date, default: null },
      distanceMeters: { type: Number, default: null },
    },
    playerScores: {
      type: [playerScoreSchema],
      default: [],
    },
    teamScores: {
      police: { type: Number, default: 0 },
      thief: { type: Number, default: 0 },
    },
    scoresFinalized: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: [
        'WAITING',
        'ROLE_ASSIGNMENT',
        'ESCAPE',
        'HUNTING',
        'CAPTURED',
        'ACTIVE',
        'PAUSED',
        'POLICE_WIN',
        'THIEF_WIN',
        'COMPLETED',
      ],
      default: 'ESCAPE',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Game', gameSchema);
