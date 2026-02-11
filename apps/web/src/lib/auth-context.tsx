"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { API_BASE } from "@/lib/api";

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  avatarUrl?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  login: () => void;
  logout: () => void;
  setSession: (token: string) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  isLoading: true,
  login: () => {},
  logout: () => {},
  setSession: () => {},
});

const TOKEN_KEY = "clawsec_token";

function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

async function verifyToken(jwt: string): Promise<AuthUser | null> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as AuthUser;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    user: AuthUser | null;
    token: string | null;
    isLoading: boolean;
  }>({ user: null, token: null, isLoading: true });

  useEffect(() => {
    let cancelled = false;
    const stored = getStoredToken();
    const init = stored ? verifyToken(stored) : Promise.resolve(null);

    init.then((u) => {
      if (cancelled) return;
      if (u && stored) {
        setState({ user: u, token: stored, isLoading: false });
      } else {
        if (stored) localStorage.removeItem(TOKEN_KEY);
        setState({ user: null, token: null, isLoading: false });
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(() => {
    window.location.href = `${API_BASE}/api/v1/auth/google`;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setState({ user: null, token: null, isLoading: false });
    window.location.href = "/login";
  }, []);

  const setSession = useCallback((jwt: string) => {
    localStorage.setItem(TOKEN_KEY, jwt);
    verifyToken(jwt).then((u) => {
      if (u) {
        setState({ user: u, token: jwt, isLoading: false });
      }
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: state.user,
        token: state.token,
        isLoading: state.isLoading,
        login,
        logout,
        setSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
