import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiClient, setAccessToken } from '@/lib/api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  companyId: string | null;
  isPlatformAdmin: boolean;
  roles: string[];
  permissions: string[];
}
export interface Company {
  id: string;
  tradeName: string;
  status: string;
}

interface AuthState {
  user: AuthUser | null;
  company: Company | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);
const STORAGE_KEY = 'dk_auth_user';

function hasPerm(granted: string[], required: string): boolean {
  if (!required) return true;
  if (granted.includes('*:*')) return true;
  if (granted.includes(required)) return true;
  const [resource] = required.split(':');
  return granted.includes(`${resource}:*`);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const refreshed = await apiClient.refreshToken();
        if (refreshed) {
          const parsed = JSON.parse(stored);
          setUser(parsed.user);
          setCompany(parsed.company);
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
      setReady(true);
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiClient.post<{ data: { accessToken: string; user: AuthUser; company: Company | null } }>('/auth/login', { email, password });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    setCompany(res.data.company);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ user: res.data.user, company: res.data.company }));
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      /* ignore */
    }
    setAccessToken(null);
    setUser(null);
    setCompany(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const can = (permission: string) => (user ? hasPerm(user.permissions, permission) : false);

  return <AuthContext.Provider value={{ user, company, ready, login, logout, can }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
