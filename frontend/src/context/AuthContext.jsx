import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getMe, logout as apiLogout, switchDemoRole as apiSwitchRole, IS_MOCK } from '../api/index';
import { initStore } from '../api/store';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (IS_MOCK) initStore();
    getMe()
      .then(u => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback((u) => setUser(u), []);

  const clearLocalSession = useCallback(() => {
    try {
      sessionStorage.removeItem('ml_token');
      sessionStorage.removeItem('ml_current_user');
    } catch {
      // Silently fail
    }
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  const switchRole = useCallback(async (userId) => {
    const u = await apiSwitchRole(userId);
    setUser(u);
    return u;
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const u = await getMe();
      setUser(u);
    } catch {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, clearLocalSession, switchRole, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
