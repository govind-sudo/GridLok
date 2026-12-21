import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/axios';
import { connectSocket, disconnectSocket } from '../api/socket';

const AuthContext = createContext(null);

function applyPreferencesToDom(prefs) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.accent = prefs?.themeAccent || 'green';
    document.documentElement.dataset.muted = String(prefs?.soundEnabled === false);
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      applyPreferencesToDom(data.user?.preferences);
      return data.user;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    api
      .get('/auth/me')
      .then((res) => {
        if (!cancelled) {
          setUser(res.data.user);
          applyPreferencesToDom(res.data.user?.preferences);
          connectSocket();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
          disconnectSocket();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    setUser(data.user);
    applyPreferencesToDom(data.user?.preferences);
    connectSocket();
    return data.user;
  };

  const signup = async (payload) => {
    const { data } = await api.post('/auth/signup', payload);
    setUser(data.user);
    applyPreferencesToDom(data.user?.preferences);
    connectSocket();
    return data.user;
  };

  const updatePreferences = async (prefs) => {
    const { data } = await api.patch('/auth/preferences', prefs);
    setUser(data.user);
    applyPreferencesToDom(data.user?.preferences);
    return data.user;
  };

  const setUserData = useCallback((nextUser) => {
    setUser(nextUser);
    applyPreferencesToDom(nextUser?.preferences);
  }, []);

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Proceed clearing local state
    }
    setUser(null);
    disconnectSocket();
  };

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    signup,
    logout,
    refreshUser,
    updatePreferences,
    setUserData,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
