import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { getSession, signIn, signOut } from '../lib/auth/client';
import type { AuthUser } from '../lib/auth/protocol.cjs';
import { useSettings } from './useSettings';

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  busy: boolean;
  error: string;
  refresh: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}
const AuthContext = createContext<AuthState | null>(null);
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const revision = useRef(0);
  const checking = useRef(false);
  const mutating = useRef(false);
  const currentUser = useRef<AuthUser | null>(null);
  const queryClient = useQueryClient();
  const { setPsnId } = useSettings();
  const refresh = useCallback(async () => {
    if (checking.current || mutating.current) return;
    checking.current = true;
    const version = revision.current;
    try {
      const next = await getSession();
      if (version === revision.current) {
        if (currentUser.current?.username !== next?.username) {
          await queryClient.cancelQueries();
          if (version !== revision.current) return;
          queryClient.clear();
        }
        currentUser.current = next;
        setUser(next);
        setError('');
      }
    } catch { if (version === revision.current) setError('暂时无法检查登录状态，请重试'); }
    finally { checking.current = false; setLoading(false); }
  }, [queryClient]);
  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    const interval = setInterval(() => void refresh(), 120000);
    return () => { subscription.remove(); clearInterval(interval); };
  }, [refresh]);
  const login = async (username: string, password: string) => {
    if (mutating.current) throw new Error('正在处理，请稍候');
    mutating.current = true;
    revision.current++; setBusy(true);
    try {
      const next = await signIn(username, password);
      await queryClient.cancelQueries();
      queryClient.clear();
      currentUser.current = next;
      setPsnId(next.username); setUser(next); setError('');
    } finally { mutating.current = false; setBusy(false); setLoading(false); }
  };
  const logout = async () => {
    if (mutating.current) return;
    mutating.current = true;
    revision.current++; setBusy(true);
    try {
      await signOut();
      await queryClient.cancelQueries();
      currentUser.current = null;
      queryClient.clear(); setUser(null); setError('');
    } finally { mutating.current = false; setBusy(false); }
  };
  return <AuthContext.Provider value={{ user, loading, busy, error, refresh, login, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider missing');
  return value;
}
