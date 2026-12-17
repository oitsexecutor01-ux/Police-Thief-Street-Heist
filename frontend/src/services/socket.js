import { io } from 'socket.io-client';
import { getStoredToken } from '../utils/storage';

const DEFAULT_API_URL = import.meta.env.PROD
  ? 'https://police-thief-street-heist.onrender.com/api'
  : 'http://localhost:5500/api';

const API_URL = import.meta.env.VITE_API_URL || DEFAULT_API_URL;
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || API_URL.replace(/\/api\/?$/, '');

let socketInstance = null;

/**
 * Returns a JWT-authenticated Socket.IO client instance.
 * Re-creates or updates auth token if needed.
 */
export const getSocket = () => {
  const token = getStoredToken();

  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      auth: { token },
    });
  } else {
    socketInstance.auth = { token };
  }

  return socketInstance;
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
};
