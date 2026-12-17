# Police-Thief-Street-Heist
# Thief vs Police — GPS Multiplayer Outdoor Game (Step 1: Foundation)

Live URL: https://police-thief-street-heist.onrender.com

A real-time GPS-based multiplayer outdoor game where players join a room and compete as two teams: **Police Team** and **Thief Team**.

> **Current Scope (Step 8 – Complete):** Full MERN stack GPS multiplayer Thief vs Police game featuring JWT authentication, real-time Socket.IO lobby & team management, live OpenStreetMap GPS tracking, Option C visibility (5-min Escape + 30s Leader Tracking), 100m Police proximity detection, Thief-only WebRTC voice chat, server-authoritative 100m capture, `POLICE_WIN` / `THIEF_WIN` winning conditions, score calculation & MongoDB stats persistence, and tactical Game Result screen.

---

## Tech Stack

- **Frontend:** React.js, Vite, Tailwind CSS, React Router, Axios, Lucide React, Leaflet / React Leaflet
- **Backend:** Node.js, Express.js, MongoDB, Mongoose, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`

---

## Project Structure

```text
Game/
├── backend/
│   ├── config/          # MongoDB connection
│   ├── controllers/     # Auth & Room request handlers
│   ├── middleware/      # JWT protection & centralized error handling
│   ├── models/          # Mongoose schemas (User, Room)
│   ├── routes/          # Express API routes (/api/auth, /api/rooms)
│   ├── sockets/         # Socket.IO initialization scaffold
│   ├── utils/           # JWT & room code generators
│   ├── .env.example     # Backend environment template
│   └── server.js        # Express + HTTP + Socket.IO entry point
└── frontend/
    ├── src/
    │   ├── assets/      # Static assets
    │   ├── components/  # Reusable UI components & route guards
    │   ├── context/     # AuthContext for JWT session state
    │   ├── hooks/       # Custom hooks (useAuth)
    │   ├── layouts/     # Page layouts (MainLayout)
    │   ├── pages/       # Landing, Login, Register, Dashboard, Create/Join Room, Lobby
    │   ├── services/    # Axios client & API service modules
    │   └── utils/       # Storage & formatting helpers
    └── .env.example     # Frontend environment template
```

---

## Prerequisites

- **Node.js** (v18+ recommended)
- **MongoDB** (running locally on `127.0.0.1:27017` or a MongoDB Atlas URI)

---

## Installation & Setup

### 1. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in `backend/` (or copy `.env.example`):

```env
PORT=5500
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/thief-vs-police
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

### 2. Frontend Setup

```bash
cd frontend
npm install
```

Create a `.env` file in `frontend/` (or copy `.env.example`):

```env
VITE_API_URL=http://localhost:5500/api
```

---

## Running the Application

Start both servers in separate terminals:

**Terminal 1 — Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm run dev
```

- Frontend URL: `http://localhost:5173`
- Backend API Health Check: `http://localhost:5500/api/health`
