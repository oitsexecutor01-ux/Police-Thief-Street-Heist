import axios from 'axios';
import {
  getStoredToken,
  removeStoredToken,
  removeStoredUser,
} from '../utils/storage';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5500/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      return Promise.reject(
        new Error(
          'Unable to reach the game server. Check your internet connection.'
        )
      );
    }

    if (error.response.status === 401) {
      const path = window.location.pathname;
      if (path !== '/login' && path !== '/register' && path !== '/') {
        removeStoredToken();
        removeStoredUser();
      }
    }

    return Promise.reject(error);
  }
);

export default api;
