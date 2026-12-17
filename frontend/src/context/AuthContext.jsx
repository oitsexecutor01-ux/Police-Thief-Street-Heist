import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getMeRequest,
  loginRequest,
  registerRequest,
} from '../services/authService';
import {
  getStoredToken,
  getStoredUser,
  removeStoredToken,
  removeStoredUser,
  setStoredToken,
  setStoredUser,
} from '../utils/storage';
import { disconnectSocket } from '../services/socket';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getStoredToken());
  const [initializing, setInitializing] = useState(() => Boolean(getStoredToken()));

  const persistSession = useCallback((nextToken, nextUser) => {
    setStoredToken(nextToken);
    setStoredUser(nextUser);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    removeStoredToken();
    removeStoredUser();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;

    const verifySession = async () => {
      if (!token) {
        if (active) setInitializing(false);
        return;
      }

      try {
        const data = await getMeRequest();
        if (active && data?.user) {
          setUser(data.user);
          setStoredUser(data.user);
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setInitializing(false);
      }
    };

    verifySession();
    return () => {
      active = false;
    };
  }, [token, clearSession]);

  const login = useCallback(
    async (credentials) => {
      const data = await loginRequest(credentials);
      persistSession(data.token, data.user);
      return data;
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload) => {
      const data = await registerRequest(payload);
      persistSession(data.token, data.user);
      return data;
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    disconnectSocket();
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      initializing,
      isAuthenticated: Boolean(token && user),
      login,
      register,
      logout,
    }),
    [user, token, initializing, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
