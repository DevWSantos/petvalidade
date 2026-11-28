import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => void;
  acceptLgpd: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem('petvalidade_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('petvalidade_token');
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .get<User>('/auth/me')
      .then((res) => {
        setUser(res.data);
        localStorage.setItem('petvalidade_user', JSON.stringify(res.data));
      })
      .catch(() => {
        localStorage.removeItem('petvalidade_token');
        localStorage.removeItem('petvalidade_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (identifier: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>('/auth/login', { identifier, password });
    localStorage.setItem('petvalidade_token', res.data.token);
    localStorage.setItem('petvalidade_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  };

  const logout = () => {
    localStorage.removeItem('petvalidade_token');
    localStorage.removeItem('petvalidade_user');
    setUser(null);
  };

  const acceptLgpd = async () => {
    await api.post('/auth/lgpd-consent');
    if (user) {
      const updated = { ...user, lgpd_consent_at: new Date().toISOString() };
      setUser(updated);
      localStorage.setItem('petvalidade_user', JSON.stringify(updated));
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, acceptLgpd }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
