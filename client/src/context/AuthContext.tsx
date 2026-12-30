import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import api, { changePasswordApi, loginUser } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('medicare_token'));
  const [loading, setLoading] = useState<boolean>(true);

  const fetchCurrentUser = async () => {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data);
    } catch (err) {
      console.error('Failed to fetch user:', err);
      logout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchCurrentUser();
    } else {
      setLoading(false);
    }
  }, [token]);

  // The account was closed, or the password was changed on another computer.
  useEffect(() => {
    if (!token) return;
    const watch = api.interceptors.response.use(undefined, err => {
      if (err.response?.status === 401 && err.config?.headers?.Authorization === `Bearer ${token}`) logout();
      return Promise.reject(err);
    });
    return () => api.interceptors.response.eject(watch);
  }, [token]);

  const enter = ({ token: newToken, user: userData }: { token: string; user: User }) => {
    localStorage.setItem('medicare_token', newToken);
    setToken(newToken);
    setUser(userData);
  };
  const login = async (email: string, password: string) => enter((await loginUser({ email, password })).data);
  /** Every other computer is signed out. This one gets a new sign-in. */
  const changePassword = async (currentPassword: string, newPassword: string) => enter((await changePasswordApi({ currentPassword, newPassword })).data);

  const logout = () => {
    localStorage.removeItem('medicare_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, changePassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
